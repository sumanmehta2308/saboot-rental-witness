import { createContext, useContext, useEffect, useState } from 'react';
import axiosClient, { getAccessToken, setAccessToken } from '../api/axiosClient';

const AuthContext = createContext(null);
const MODE_STORAGE_KEY = 'saboot_active_mode';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeMode, setActiveModeState] = useState(
    () => localStorage.getItem(MODE_STORAGE_KEY) || 'TENANT'
  );

  const setActiveMode = (mode) => {
    const normalized = mode === 'OWNER' ? 'OWNER' : 'TENANT';
    setActiveModeState(normalized);
    localStorage.setItem(MODE_STORAGE_KEY, normalized);
  };

  const fetchMe = async () => {
    if (!getAccessToken()) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await axiosClient.get('/auth/me');
      setUser(data.user);
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMe();
  }, []);

  const login = async (credentials, preferredMode = null) => {
    const { data } = await axiosClient.post('/auth/login', credentials);
    setAccessToken(data.accessToken);
    setUser(data.user);
    if (preferredMode) {
      setActiveMode(preferredMode);
    }
    return data.user;
  };

  const register = async (payload, preferredMode = 'TENANT') => {
    const { data } = await axiosClient.post('/auth/register', payload);
    setAccessToken(data.accessToken);
    setUser(data.user);
    setActiveMode(preferredMode);
    return data.user;
  };

  const logout = async () => {
    try {
      await axiosClient.post('/auth/logout');
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        activeMode,
        setActiveMode,
        login,
        register,
        logout,
        refreshUser: fetchMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
