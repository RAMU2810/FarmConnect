
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { postApi } from "../src/api";
import WorkerRoleProfileFields from "../components/WorkerRoleProfileFields";
import { roleOptions, roleRoutes } from "../roleUtils";
import { normalizePersonName } from "../../shared/nameUtils.js";

function PasswordRule({ valid, children }) {
  return (
    <p className={valid ? "rule-valid" : "rule-invalid"}>
      <span className="rule-circle">{valid ? "✓" : ""}</span>
      {children}
    </p>
  );
}

function Register() {
  const navigate = useNavigate();

  const [roles, setRoles] = useState([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [workerProfile, setWorkerProfile] = useState({
    location: "",
    skills: "",
    experienceYears: "0",
    wageType: "daily",
    wageAmount: "",
    availableDate: ""
  });
  const [otp, setOtp] = useState("");
  const [verificationId, setVerificationId] = useState("");
  const [verified, setVerified] = useState(false);
  const [showPasswordRules, setShowPasswordRules] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (!resendSeconds) return undefined;
    const timer = setTimeout(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const rules = {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password)
  };

  const registrationIsValid = () => {
    if (!roles.length || !name.trim() || !email.trim() || !mobileNumber.trim() || !password) {
      setStatus({ type: "error", message: "Complete all account and role fields before requesting a code." });
      return false;
    }
    if (password !== confirmPassword) {
      setStatus({ type: "error", message: "Passwords do not match." });
      return false;
    }
    if (!Object.values(rules).every(Boolean)) {
      setStatus({ type: "error", message: "Please satisfy all password requirements first." });
      return false;
    }
    if (roles.includes("worker") &&
        (!workerProfile.location.trim() ||
          !workerProfile.skills.split(",").some((skill) => skill.trim()) ||
          !workerProfile.wageAmount ||
          !workerProfile.availableDate)) {
      setStatus({ type: "error", message: "Complete all Worker profile details before requesting a code." });
      return false;
    }
    return true;
  };

  const getRegistrationPayload = () => ({
    name: normalizePersonName(name),
    email: email.trim(),
    mobileNumber: mobileNumber.trim(),
    password,
    roles,
    ...(roles.includes("worker")
      ? {
          workerProfile: {
            fullName: normalizePersonName(name),
            mobileNumber: mobileNumber.trim(),
            location: workerProfile.location.trim(),
            skills: workerProfile.skills.split(",").map((skill) => skill.trim()).filter(Boolean),
            experienceYears: Number(workerProfile.experienceYears),
            wageType: workerProfile.wageType,
            wageAmount: Number(workerProfile.wageAmount),
            availableDates: workerProfile.availableDate ? [workerProfile.availableDate] : []
          }
        }
      : {})
  });

  const handleSendOTP = async () => {
    if (!registrationIsValid()) return;

    try {
      const result = await postApi("/auth/register", getRegistrationPayload());
      setVerificationId(result.data.verificationId);
      setVerified(false);
      setOtp("");
      setResendSeconds(60);
      setStatus({ type: "info", message: "A verification code has been sent to your email." });
    } catch (error) {
      setStatus({ type: "error", message: error.message });
    }
  };

  const handleResendOTP = async () => {
    try {
      const result = await postApi("/auth/register/resend-otp", { email: email.trim() });
      setVerificationId(result.data.verificationId);
      setOtp("");
      setVerified(false);
      setResendSeconds(60);
      setStatus({ type: "info", message: "A new verification code has been sent to your email." });
    } catch (error) {
      setStatus({ type: "error", message: error.message });
    }
  };

  const handleVerifyOTP = async () => {
    if (!verificationId) {
      setStatus({ type: "error", message: "Request a verification code first." });
      return;
    }
    if (!/^\d{6}$/.test(otp)) {
      setStatus({ type: "error", message: "Please enter the 6-digit code from your email." });
      return;
    }

    try {
      const result = await postApi("/auth/register/verify", { verificationId, otp });
      const { user, token } = result.data;
      const dashboard = roleRoutes[user.activeRole || user.role];
      if (!dashboard) {
        setStatus({ type: "error", message: "Your account role does not have a dashboard." });
        return;
      }
      localStorage.setItem("currentUser", JSON.stringify(user));
      localStorage.setItem("authToken", token);
      setVerified(true);
      setStatus({ type: "success", message: "Email verified. Opening your dashboard..." });
      navigate(dashboard, { replace: true });
    } catch (error) {
      setVerified(false);
      setStatus({ type: "error", message: error.message });
    }
  };

  const handleRegister = (e) => {
    e.preventDefault();

    if (!registrationIsValid()) return;

    if (!verified) {
      setStatus({ type: "error", message: "Please verify your email before registering." });
      return;
    }

    if (!Object.values(rules).every(Boolean)) {
      setStatus({ type: "error", message: "Please satisfy all password requirements." });
      return;
    }

    setStatus({ type: "success", message: "Registration successful. Opening your dashboard..." });
    const activeRole = roles[0];
    navigate(roleRoutes[activeRole], { replace: true });
  };

  const toggleRole = (role) => {
    setRoles((current) => current.includes(role)
      ? current.filter((value) => value !== role)
      : [...current, role]);
  };

  const handleWorkerProfileChange = (field, value) => {
    setWorkerProfile((current) => ({ ...current, [field]: value }));
  };

  return (
    <div className="auth-page">
      <div className="auth-card register-card">

        <h1 className="auth-logo">
          <Link to="/">🌱 FarmConnect</Link>
        </h1>

        <h2 className="auth-heading">
          Create Account
        </h2>

        <p className="auth-subtitle">
          Register to get started
        </p>

        <form className="compact-form" onSubmit={handleRegister}>

          <div className="form-group">
            <label>Select Your Roles</label>
            <div className="registration-role-list">
              {roleOptions.map(({ value, label, description }) => (
                <label
                  className={roles.includes(value)
                    ? "registration-role-option is-selected"
                    : "registration-role-option"}
                  key={value}
                >
                  <input
                    type="checkbox"
                    checked={roles.includes(value)}
                    onChange={() => toggleRole(value)}
                    disabled={Boolean(verificationId)}
                  />
                  <span>
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label>Full Name</label>

            <input
              type="text"
              placeholder="Enter your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setName((current) => normalizePersonName(current))}
              disabled={Boolean(verificationId)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="register-mobile-number">Phone Number</label>
            <input
              id="register-mobile-number"
              type="tel"
              placeholder="Enter your phone number"
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              disabled={Boolean(verificationId)}
              maxLength={25}
              required
            />
          </div>

          {roles.includes("worker") && (
            <WorkerRoleProfileFields
              value={workerProfile}
              onChange={handleWorkerProfileChange}
              disabled={Boolean(verificationId)}
            />
          )}

          <div className="form-group">
            <label>Email Address</label>

            <div className="email-otp">
              <input
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setVerified(false);
                  setOtp("");
                }}
                disabled={Boolean(verificationId)}
                required
              />

              <button
                type="button"
                className="otp-send"
                onClick={handleSendOTP}
                disabled={Boolean(verificationId)}
              >
                Send OTP
              </button>
            </div>
          </div>

          <div className="form-group">
            <label>Enter OTP</label>

            <div className="email-otp">
              <input
                type="text"
                placeholder="Enter 6-digit OTP"
                maxLength="6"
                inputMode="numeric"
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, ""));
                  setVerified(false);
                }}
                disabled={!verificationId || verified}
              />

              <button
                type="button"
                className="otp-send"
                onClick={handleVerifyOTP}
                disabled={!verificationId || verified}
              >
                Verify
              </button>
            </div>
          </div>

          {verificationId && !verified && (
            <div className="otp-resend-row">
              <button
                type="button"
                className="otp-resend"
                onClick={handleResendOTP}
                disabled={resendSeconds > 0}
              >
                {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : "Resend OTP"}
              </button>
            </div>
          )}

          {status.message && (
            <p className={`form-feedback ${status.type}`} role="status" aria-live="polite">
              {status.type === "success" ? "✓ " : status.type === "error" ? "! " : "• "}
              {status.message}
            </p>
          )}

          <div className="form-group">
            <label>Password</label>

            <input
              type="password"
              placeholder="Create a password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setShowPasswordRules(e.target.value.length > 0);
              }}
              disabled={Boolean(verificationId)}
              required
            />

            {showPasswordRules && (
              <div className="password-rules">

                <PasswordRule valid={rules.length}>
                  At least 8 characters
                </PasswordRule>

                <PasswordRule valid={rules.uppercase}>
                  One uppercase letter
                </PasswordRule>

                <PasswordRule valid={rules.lowercase}>
                  One lowercase letter
                </PasswordRule>

                <PasswordRule valid={rules.number}>
                  One number
                </PasswordRule>

                <PasswordRule valid={rules.special}>
                  One special character
                </PasswordRule>

              </div>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="register-confirm-password">Confirm Password</label>
            <input
              id="register-confirm-password"
              type="password"
              placeholder="Confirm your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={Boolean(verificationId)}
              required
            />
          </div>

          <button type="submit" className="auth-submit">
            Register
          </button>

        </form>

        <p className="auth-switch">
          Already have an account?{" "}
          <Link to="/login">Login</Link>
        </p>

        <Link to="/" className="back-home">
          ← Back to Home
        </Link>

      </div>
    </div>
  );
}

export default Register;
