export const roleOptions = [
  {
    value: 'farmer',
    label: 'Farmer',
    description: 'List produce and manage your farm.'
  },
  {
    value: 'buyer',
    label: 'Customer',
    description: 'Discover and purchase farm produce.'
  },
  {
    value: 'worker',
    label: 'Worker',
    description: 'Find agricultural work and manage applications.'
  },
  {
    value: 'equipment_owner',
    label: 'Equipment Owner',
    description: 'Offer your agricultural equipment for rent.'
  }
];

export const roleRoutes = {
  farmer: '/farmer/dashboard',
  buyer: '/customer/dashboard',
  worker: '/worker/dashboard',
  equipment_owner: '/equipment/dashboard',
  admin: '/admin/dashboard'
};

const roleAliases = new Map([
  ['customer', 'buyer'],
  ['equipment', 'equipment_owner'],
  ['equipmentprovider', 'equipment_owner']
]);

export const normalizeRole = (role) => {
  if (typeof role !== 'string') return '';
  const normalized = role.trim().toLowerCase();
  return roleAliases.get(normalized) || normalized;
};

export const getAssignedRoles = (user) => {
  const roles = Array.isArray(user?.roles) ? user.roles : [user?.role];
  return [...new Set(roles.map(normalizeRole).filter(Boolean))];
};

export const readStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('currentUser') || 'null');
  } catch {
    return null;
  }
};

export const roleLabel = (role) =>
  roleOptions.find((option) => option.value === role)?.label || role;
