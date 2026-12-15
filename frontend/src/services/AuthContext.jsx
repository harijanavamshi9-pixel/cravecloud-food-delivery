import { createContext, useContext, useEffect, useState } from 'react';
import { authAPI } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('cravecloud_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('cravecloud_token'));
  const [selectedLocation, setSelectedLocation] = useState(
    () => localStorage.getItem('cravecloud_location') || 'Indiranagar, Bengaluru'
  );
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('cravecloud_token')));

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    authAPI
      .me()
      .then((res) => {
        setUser(res.data.user);
        localStorage.setItem('cravecloud_user', JSON.stringify(res.data.user));
        if (res.data.user?.selected_location) {
          setSelectedLocation(res.data.user.selected_location);
        }
      })
      .catch(() => {
        localStorage.removeItem('cravecloud_token');
        localStorage.removeItem('cravecloud_user');
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const persistSession = (newToken, newUser) => {
    localStorage.setItem('cravecloud_token', newToken);
    localStorage.setItem('cravecloud_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    if (newUser?.selected_location) {
      setSelectedLocation(newUser.selected_location);
      localStorage.setItem('cravecloud_location', newUser.selected_location);
    }
  };

  const login = async (email, password) => {
    const res = await authAPI.login({ email, password });
    persistSession(res.data.token, res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await authAPI.register(payload);
    persistSession(res.data.token, res.data.user);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem('cravecloud_token');
    localStorage.removeItem('cravecloud_user');
    setToken(null);
    setUser(null);
  };

  const refreshUser = async () => {
    if (!token) return null;
    const res = await authAPI.me();
    setUser(res.data.user);
    localStorage.setItem('cravecloud_user', JSON.stringify(res.data.user));
    return res.data.user;
  };

  const updateLocation = async (location) => {
    setSelectedLocation(location);
    localStorage.setItem('cravecloud_location', location);
    if (token) {
      try {
        const res = await authAPI.updateProfile({ selected_location: location });
        setUser(res.data.user);
        localStorage.setItem('cravecloud_user', JSON.stringify(res.data.user));
      } catch {
        // Keep local location even if API update fails
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        selectedLocation,
        login,
        register,
        logout,
        refreshUser,
        updateLocation,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
