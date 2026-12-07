import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { config } from '../config/env.js';
import {
  filterRecords,
  findRecord,
  insertRecord,
  removeRecord,
  removeRecords,
  updateRecord,
  withTransaction
} from '../data/repository.js';
import { AppError, badRequest } from '../utils/errors.js';
import { isValidEmail, requireString } from '../utils/validation.js';
import { generateOTP, hashOTP, verifyOTP } from '../utils/generateOTP.js';
import { sendOtpEmail } from '../utils/emailService.js';
import { createWorkerProfileRecord, validateWorkerProfile } from './workerController.js';
import { normalizePersonName } from '../../shared/nameUtils.js';
import {
  getActiveRole,
  getUserRoles,
  normalizeRole,
  normalizeUserRoles,
  publicRoles
} from '../utils/roles.js';

const OTP_LIFETIME_MS = 5 * 60 * 1000;
const OTP_RESEND_WAIT_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const registrationRoles = publicRoles;
const accountRoles = new Set([...registrationRoles, 'admin']);
const validOtpPurposes = new Set(['registration', 'password_reset']);

const publicUser = (user) => {
  const { passwordHash, ...safeUser } = normalizeUserRoles(user);
  return safeUser;
};

const createToken = (user) =>
  jwt.sign({ sub: user.id, role: getActiveRole(user) }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn
  });

const normalizeEmail = (value) =>
  requireString(value, 'email', { max: 254 }).toLowerCase();

const validateMobileNumber = (value) => {
  const mobileNumber = requireString(value, 'mobileNumber', { max: 25 });
  const digits = mobileNumber.replace(/\D/g, '');
  if (!/^[+\d\s()-]+$/.test(mobileNumber) || digits.length < 7 || digits.length > 15) {
    throw badRequest('mobileNumber must contain between 7 and 15 digits.');
  }
  return mobileNumber;
};

const validatePassword = (password) => {
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    throw badRequest('Password must be between 8 and 72 characters.');
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw badRequest('Password must contain at least one letter and one number.');
  }
  return password;
};

const findChallenge = (verificationId, purpose) =>
  findRecord(
    'authChallenges',
    (challenge) => challenge.id === verificationId && challenge.purpose === purpose,
    { includeSecrets: true }
  );

const secondsUntilResend = (lastSentAt) =>
  Math.max(0, Math.ceil((lastSentAt + OTP_RESEND_WAIT_MS - Date.now()) / 1000));

const issueChallenge = async ({ purpose, email, registration }) => {
  if (!validOtpPurposes.has(purpose)) throw new Error('Unsupported OTP purpose.');
  let cooldown = await findRecord('otpCooldowns', (entry) =>
    entry.email === email && entry.purpose === purpose
  );
  if (cooldown?.inFlight) {
    throw new AppError(429, 'An OTP request is already being processed.');
  }
  const existing = await findRecord('authChallenges', (challenge) =>
    challenge.email === email && challenge.purpose === purpose
  );
  const lastSentAt = Math.max(
    registration?.lastOtpSentAt || 0,
    cooldown?.lastSentAt || 0,
    existing?.lastSentAt || 0
  ) || null;
  const retryAfterSeconds = lastSentAt ? secondsUntilResend(lastSentAt) : 0;
  if (retryAfterSeconds > 0) {
    throw new AppError(429, `Please wait ${retryAfterSeconds} seconds before requesting another OTP.`);
  }

  const cooldownEntry = cooldown || {
    id: randomUUID(),
    email,
    purpose,
    lastSentAt: 0,
    inFlight: false
  };
  if (!cooldown) {
    cooldown = await insertRecord('otpCooldowns', cooldownEntry);
  }
  const previousLastSentAt = cooldownEntry.lastSentAt;
  cooldownEntry.inFlight = true;
  await updateRecord('otpCooldowns', cooldownEntry.id, { inFlight: true });
  const now = Date.now();
  let challenge;

  try {
    const otp = generateOTP();
    const { salt, hash } = await hashOTP(otp);
    challenge = {
      id: randomUUID(),
      email,
      purpose,
      salt,
      otpHash: hash,
      attempts: 0,
      createdAt: now,
      expiresAt: new Date(now + OTP_LIFETIME_MS),
      lastSentAt: now
    };

    await removeRecords('authChallenges', (entry) =>
      entry.email === email && entry.purpose === purpose
    );
    await insertRecord('authChallenges', challenge);

    try {
      await sendOtpEmail(email, otp, purpose);
    } catch (error) {
      console.error(`FarmConnect OTP email delivery failed (${error.code || error.name || 'SMTP error'}).`);
      throw error instanceof AppError
        ? error
        : new AppError(503, 'Unable to send the OTP email. Please try again later.');
    }

    await updateRecord('otpCooldowns', cooldownEntry.id, { lastSentAt: now, inFlight: false });
    if (registration) {
      await updateRecord('pendingRegistrations', registration.id, { lastOtpSentAt: now });
    }
    return challenge;
  } catch (error) {
    if (challenge) {
      await removeRecord('authChallenges', challenge.id);
    }
    await updateRecord('otpCooldowns', cooldownEntry.id, {
      inFlight: false,
      lastSentAt: previousLastSentAt
    });
    if (!previousLastSentAt) {
      await removeRecord('otpCooldowns', cooldownEntry.id);
    }
    throw error;
  }
};

const verifyChallenge = async (verificationId, otp, purpose) => {
  const challenge = await findChallenge(verificationId, purpose);
  if (!challenge || challenge.expiresAt <= Date.now()) {
    if (challenge) await removeRecord('authChallenges', challenge.id);
    throw new AppError(400, 'Invalid or expired OTP.');
  }
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    await removeRecord('authChallenges', challenge.id);
    throw new AppError(400, 'Invalid or expired OTP.');
  }

  if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
    challenge.attempts += 1;
    if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
      await removeRecord('authChallenges', challenge.id);
    } else {
      await updateRecord('authChallenges', challenge.id, { attempts: challenge.attempts });
    }
    throw badRequest('otp must be a 6-digit code.');
  }

  const isValid = await verifyOTP(otp, challenge.salt, challenge.otpHash);
  const currentChallenge = await findChallenge(verificationId, purpose);
  if (!currentChallenge) throw new AppError(400, 'Invalid or expired OTP.');
  if (!isValid) {
    const attempts = currentChallenge.attempts + 1;
    if (attempts >= OTP_MAX_ATTEMPTS) {
      await removeRecord('authChallenges', currentChallenge.id);
    } else {
      await updateRecord('authChallenges', currentChallenge.id, { attempts });
    }
    throw new AppError(400, 'Invalid or expired OTP.');
  }
  await removeRecord('authChallenges', currentChallenge.id);
  return challenge;
};

export const register = async (req, res) => {
  const body = req.body || {};
  const name = normalizePersonName(requireString(body.name, 'name', { max: 100 }));
  const email = normalizeEmail(body.email);
  const mobileNumber = body.mobileNumber ? validateMobileNumber(body.mobileNumber) : '';
  const password = validatePassword(body.password);
  const requestedRoles = body.roles === undefined
    ? typeof body.role === 'string' ? [body.role] : []
    : body.roles;

  if (!isValidEmail(email)) throw badRequest('A valid email address is required.');
  if (!Array.isArray(requestedRoles) || !requestedRoles.length ||
      requestedRoles.length > registrationRoles.length) {
    throw badRequest(`roles must contain one or more of: ${registrationRoles.join(', ')}.`);
  }
  const roles = [...new Set(requestedRoles.map(normalizeRole))];
  if (roles.some((role) => !registrationRoles.includes(role))) {
    throw badRequest(`roles must contain only: ${registrationRoles.join(', ')}. Admin accounts cannot be registered publicly.`);
  }
  const role = roles[0];
  const workerProfile = roles.includes('worker')
    ? validateWorkerProfile({
      ...(body.workerProfile || {}),
      fullName: name,
      mobileNumber: body.workerProfile?.mobileNumber || mobileNumber,
      location: body.workerProfile?.location || (typeof body.location === 'string' ? body.location : '')
    })
    : null;
  if (await findRecord('users', (user) => user.email === email) ||
      await findRecord('pendingRegistrations', (registration) => registration.email === email)) {
    throw new AppError(409, 'An account with this email already exists or is awaiting verification.');
  }

  const registration = {
    id: randomUUID(),
    name,
    email,
    mobileNumber,
    passwordHash: await bcrypt.hash(password, 12),
    role,
    roles,
    workerProfile,
    location: typeof body.location === 'string' ? body.location.trim() : '',
    createdAt: new Date().toISOString(),
    lastOtpSentAt: null
  };
  await insertRecord('pendingRegistrations', registration);
  try {
    const challenge = await issueChallenge({
      purpose: 'registration',
      email,
      registration
    });
    return res.status(202).json({
      success: true,
      message: 'Verification OTP sent to your email.',
      data: { verificationId: challenge.id, email }
    });
  } catch (error) {
    await removeRecord('pendingRegistrations', registration.id);
    throw error;
  }
};

export const verifyRegistration = async (req, res) => {
  const body = req.body || {};
  const challenge = await verifyChallenge(
    body.verificationId,
    body.otp,
    'registration'
  );
  const registration = await findRecord(
    'pendingRegistrations',
    (entry) => entry.email === challenge.email,
    { includeSecrets: true }
  );
  if (!registration) throw new AppError(400, 'Invalid or expired OTP.');
  const roles = getUserRoles(registration).filter((role) => registrationRoles.includes(role));
  if (!roles.length) throw new AppError(400, 'Invalid or expired OTP.');
  const role = roles[0];
  const user = {
    id: registration.id,
    name: registration.name,
    email: registration.email,
    mobileNumber: registration.mobileNumber,
    passwordHash: registration.passwordHash,
    role,
    roles,
    activeRole: role,
    location: registration.location,
    isVerified: true,
    isBlocked: false,
    createdAt: registration.createdAt
  };
  await withTransaction(async (session) => {
    await insertRecord('users', user, { session });
    if (roles.includes('worker')) {
      await createWorkerProfileRecord(user, registration.workerProfile || {}, { session });
    }
  });
  await removeRecord('pendingRegistrations', registration.id);
  return res.json({
    success: true,
    message: 'Email verified successfully.',
    data: { user: publicUser(user), token: createToken(user) }
  });
};

export const resendRegistrationOtp = async (req, res) => {
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) throw badRequest('A valid email address is required.');
  const registration = await findRecord('pendingRegistrations', (entry) => entry.email === email);
  if (!registration) throw new AppError(404, 'No registration is awaiting verification for this email.');

  const challenge = await issueChallenge({
    purpose: 'registration',
    email,
    registration
  });
  return res.json({
    success: true,
    message: 'A new verification OTP was sent to your email.',
    data: { verificationId: challenge.id, email }
  });
};

const authenticateLogin = async (body) => {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body.password;
  if (!isValidEmail(email)) throw badRequest('A valid email address is required.');
  const user = await findRecord(
    'users',
    (entry) => entry.email === email,
    { includeSecrets: true }
  );
  if (!user) {
    const pendingRegistration = await findRecord(
      'pendingRegistrations',
      (entry) => entry.email === email,
      { includeSecrets: true }
    );
    if (pendingRegistration && typeof password === 'string' &&
        await bcrypt.compare(password, pendingRegistration.passwordHash)) {
      throw new AppError(403, 'Please verify your email to complete registration before logging in.');
    }
    throw new AppError(401, 'Email or password is incorrect.');
  }
  if (typeof password !== 'string' || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(401, 'Email or password is incorrect.');
  }
  if (user.isVerified !== true) {
    throw new AppError(403, 'Please verify your email to complete registration before logging in.');
  }
  if (user.isBlocked) throw new AppError(403, 'This account has been blocked.');
  const normalizedUser = normalizeUserRoles(user);
  if (!normalizedUser.roles.length ||
      normalizedUser.roles.some((role) => !accountRoles.has(role))) {
    throw new AppError(403, 'This account has an invalid role. Please contact support.');
  }

  return normalizedUser;
};

export const login = async (req, res) => {
  const user = await authenticateLogin(req.body || {});
  return res.json({
    success: true,
    message: 'Login successful.',
    data: { user: publicUser(user), token: createToken(user) }
  });
};

export const requestPasswordReset = async (req, res) => {
  const email = normalizeEmail((req.body || {}).email);
  if (!isValidEmail(email)) throw badRequest('A valid email address is required.');

  const user = await findRecord('users', (entry) =>
    entry.email === email && entry.isVerified === true
  );
  let verificationId = randomUUID();
  if (user) {
    try {
      verificationId = (await issueChallenge({ purpose: 'password_reset', email })).id;
    } catch (error) {
      if (!(error instanceof AppError) || error.statusCode !== 429) throw error;
      const activeChallenge = await findRecord('authChallenges', (challenge) =>
        challenge.email === email && challenge.purpose === 'password_reset'
      );
      if (activeChallenge) verificationId = activeChallenge.id;
    }
  }
  return res.status(202).json({
    success: true,
    message: 'If a verified account exists for this email, a reset code will be sent. Check your inbox and spam folder; if you requested one recently, use the latest code.',
    data: { verificationId }
  });
};

export const resetPassword = async (req, res) => {
  const body = req.body || {};
  const password = validatePassword(body.password);
  const challenge = await verifyChallenge(
    body.verificationId,
    body.otp,
    'password_reset'
  );
  const user = await findRecord('users', (entry) => entry.email === challenge.email);
  if (!user) throw new AppError(400, 'Invalid or expired OTP.');
  await updateRecord('users', user.id, { passwordHash: await bcrypt.hash(password, 12) });
  return res.json({ success: true, message: 'Password reset successfully.' });
};

export const getProfile = (req, res) => res.json({
  success: true,
  message: 'Profile retrieved successfully.',
  data: { user: publicUser(req.user) }
});

export const getRoles = async (req, res) => {
  const roles = getUserRoles(req.user);
  const workerProfile = roles.includes('worker')
    ? await findRecord('workers', (worker) => worker.userId === req.user.id)
    : null;
  const roleStatuses = roles.map((role) => ({
    role,
    status: role === 'worker' && !workerProfile ? 'profile_required' : 'active'
  }));
  return res.json({
    success: true,
    data: {
      roles: roleStatuses,
      activeRole: getActiveRole(req.user)
    }
  });
};

export const addRole = async (req, res) => {
  const body = req.body || {};
  const role = normalizeRole(body.role);
  if (!registrationRoles.includes(role)) {
    throw badRequest(`role must be one of: ${registrationRoles.join(', ')}. Admin cannot be assigned.`);
  }
  if (req.user.role === 'admin') {
    throw new AppError(403, 'Admin accounts cannot add marketplace roles.');
  }

  const roles = getUserRoles(req.user);
  const hasRole = roles.includes(role);
  const existingWorker = role === 'worker'
    ? await findRecord('workers', (worker) => worker.userId === req.user.id)
    : null;

  if (hasRole && (role !== 'worker' || existingWorker || !body.workerProfile)) {
    throw new AppError(409, 'This role is already assigned to your account.');
  }

  const workerProfile = role === 'worker'
    ? validateWorkerProfile({
      ...(body.workerProfile || {}),
      fullName: normalizePersonName(req.user.name),
      mobileNumber: body.workerProfile?.mobileNumber || req.user.mobileNumber,
      location: body.workerProfile?.location || req.user.location
    })
    : null;
  const updatedRoles = hasRole ? roles : [...roles, role];
  const activeRole = getActiveRole(req.user) || role;

  const user = await withTransaction(async (session) => {
    if (role === 'worker') {
      await createWorkerProfileRecord(req.user, workerProfile, { session });
    }
    return updateRecord('users', req.user.id, {
      roles: updatedRoles,
      activeRole
    }, { session });
  });

  return res.status(hasRole ? 200 : 201).json({
    success: true,
    message: hasRole ? 'Worker profile completed successfully.' : 'Role added successfully.',
    data: { user: publicUser(user) }
  });
};

export const switchActiveRole = async (req, res) => {
  const role = normalizeRole((req.body || {}).role);
  if (!role || !getUserRoles(req.user).includes(role)) {
    throw new AppError(403, 'You do not have access to that role.');
  }
  if (role === 'worker' &&
      !await findRecord('workers', (worker) => worker.userId === req.user.id)) {
    throw new AppError(409, 'Complete your worker profile before switching to this role.');
  }

  const user = await updateRecord('users', req.user.id, { activeRole: role });
  return res.json({
    success: true,
    message: 'Active role updated successfully.',
    data: { user: publicUser(user) }
  });
};

export const updateProfile = async (req, res) => {
  const allowedFields = [
    'name',
    'email',
    'mobileNumber',
    'location',
    'farmName',
    'farmSize',
    'address',
    'city',
    'state',
    'pincode'
  ];
  if (req.user.role === 'worker') allowedFields.push('skills');
  const body = req.body || {};
  const fields = Object.keys(body);
  if (!fields.length || fields.some((field) => !allowedFields.includes(field))) {
    throw badRequest('Provide at least one supported profile field.');
  }

  const values = {};
  for (const field of fields) {
    if (field === 'email') {
      const email = normalizeEmail(body.email);
      if (!isValidEmail(email)) throw badRequest('Enter a valid email address.');
      const existingUser = await findRecord(
        'users',
        (user) => user.email === email && user.id !== req.user.id
      );
      if (existingUser) throw new AppError(409, 'An account with this email already exists.');
      values.email = email;
      continue;
    }
    if (field === 'skills') {
      if (!Array.isArray(body.skills) || body.skills.length < 1 || body.skills.length > 30) {
        throw badRequest('skills must be an array containing 1 to 30 skills.');
      }
      const skills = body.skills.map((skill) => requireString(skill, 'skill', { max: 60 }));
      values.skills = [...new Map(skills.map((skill) => [skill.toLowerCase(), skill])).values()];
      continue;
    }
    const max = field === 'address' || field === 'farmSize' ? 500 : 100;
    const min = ['name', 'mobileNumber'].includes(field) ? 1 : 0;
    const value = requireString(body[field], field, { max, min });
    values[field] = field === 'name' ? normalizePersonName(value) : value;
  }
  if (Object.hasOwn(values, 'mobileNumber')) {
    values.mobileNumber = validateMobileNumber(values.mobileNumber);
  }
  if (Object.hasOwn(values, 'pincode') && values.pincode && !/^\d{6}$/.test(values.pincode)) {
    throw badRequest('pincode must contain exactly 6 digits.');
  }
  if (getUserRoles(req.user).includes('worker')) {
    const worker = await findRecord('workers', (entry) => entry.userId === req.user.id);
    if (worker) {
      const workerValues = {};
      if (Object.hasOwn(values, 'name')) workerValues.fullName = values.name;
      if (req.user.role === 'worker') {
        if (Object.hasOwn(values, 'mobileNumber')) workerValues.mobileNumber = values.mobileNumber;
        if (Object.hasOwn(values, 'address')) workerValues.location = values.address;
        if (Object.hasOwn(values, 'location')) workerValues.location = values.location;
        if (Object.hasOwn(values, 'skills')) workerValues.skills = values.skills;
      }
      if (Object.keys(workerValues).length) {
        await updateRecord('workers', worker.id, {
          ...workerValues,
          updatedAt: new Date().toISOString()
        });
      }
    }
  }
  const user = await updateRecord('users', req.user.id, values);
  return res.json({
    success: true,
    message: 'Profile updated successfully.',
    data: { user: publicUser(user) }
  });
};
