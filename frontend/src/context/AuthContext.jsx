import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(localStorage.getItem('farmconnect_token') || '');
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('farmconnect_user') || 'null'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (token) {
      localStorage.setItem('farmconnect_token', token);
      api.get('/auth/me')
        .then(({ data }) => {
          const currentUser = data?.data?.user ?? null;
          setUser(currentUser);
          localStorage.setItem('farmconnect_user', JSON.stringify(currentUser));
        })
        .catch(() => {
          setToken('');
          setUser(null);
          localStorage.removeItem('farmconnect_token');
          localStorage.removeItem('farmconnect_user');
        })
        .finally(() => setLoading(false));
    } else {
      setUser(null);
      setLoading(false);
    }
  }, [token]);

  const login = async (payload) => {
    const { data } = await api.post('/auth/login', payload);
    const authToken = data?.data?.token;
    const authUser = data?.data?.user;
    setToken(authToken);
    setUser(authUser);
    localStorage.setItem('farmconnect_token', authToken);
    localStorage.setItem('farmconnect_user', JSON.stringify(authUser));
    return data;
  };

  const logout = () => {
    setToken('');
    setUser(null);
    localStorage.removeItem('farmconnect_token');
    localStorage.removeItem('farmconnect_user');
  };

  const value = useMemo(() => ({ token, user, loading, login, logout, setUser }), [token, user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
