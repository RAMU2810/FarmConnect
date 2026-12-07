export const publicRoles = Object.freeze([
  'farmer',
  'buyer',
  'worker',
  'equipment_owner'
]);

const roleAliases = new Map([
  ['customer', 'buyer'],
  ['equipment', 'equipment_owner'],
  ['equipmentprovider', 'equipment_owner']
]);

export const normalizeRole = (role) => {
  if (typeof role !== 'string') return null;
  const normalized = role.trim().toLowerCase();
  return roleAliases.get(normalized) || normalized;
};

export const getUserRoles = (user) => {
  const roles = Array.isArray(user?.roles)
    ? user.roles.map(normalizeRole).filter(Boolean)
    : [];
  const legacyRole = normalizeRole(user?.role);
  if (legacyRole && !roles.includes(legacyRole)) roles.push(legacyRole);
  return [...new Set(roles)];
};

export const getActiveRole = (user) => {
  const roles = getUserRoles(user);
  const activeRole = normalizeRole(user?.activeRole);
  if (activeRole && roles.includes(activeRole)) return activeRole;
  const legacyRole = normalizeRole(user?.role);
  if (legacyRole && roles.includes(legacyRole)) return legacyRole;
  return roles[0] || null;
};

export const normalizeUserRoles = (user) => {
  const roles = getUserRoles(user);
  const activeRole = getActiveRole({ ...user, roles });
  return { ...user, roles, activeRole, role: activeRole };
};
