import { useEffect, useState } from 'react';
import { normalizePersonName } from '../shared/nameUtils.js';
import { readStoredUser } from './roleUtils.js';

const readAuthenticatedUser = () => {
  const user = readStoredUser();
  return user && typeof user === 'object' && !Array.isArray(user) ? user : null;
};

export const getWelcomeGreeting = (user) => {
  const name = normalizePersonName(user?.name);
  return name ? `Welcome, ${name}! 👋` : 'Welcome back!';
};

export const useAuthenticatedUser = () => {
  const [user, setUser] = useState(readAuthenticatedUser);

  useEffect(() => {
    const handleProfileUpdate = (event) => {
      const updatedUser = event.detail;
      if (!updatedUser || typeof updatedUser !== 'object' || Array.isArray(updatedUser)) return;
      setUser((currentUser) => ({ ...currentUser, ...updatedUser }));
    };
    const handleStorageUpdate = (event) => {
      if (event.key === 'currentUser') setUser(readAuthenticatedUser());
    };

    window.addEventListener('farmconnect:profile-updated', handleProfileUpdate);
    window.addEventListener('storage', handleStorageUpdate);
    return () => {
      window.removeEventListener('farmconnect:profile-updated', handleProfileUpdate);
      window.removeEventListener('storage', handleStorageUpdate);
    };
  }, []);

  return user;
};
