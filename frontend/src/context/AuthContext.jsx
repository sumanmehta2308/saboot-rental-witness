import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import axiosClient, { API_BASE_URL, getAccessToken, setAccessToken } from '../api/axiosClient';

const AuthContext = createContext(null);
const MODE_STORAGE_KEY = 'saboot_active_mode';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [serverWaking, setServerWaking] = useState(false);
  const [activeMode, setActiveModeState] = useState(
    () => localStorage.getItem(MODE_STORAGE_KEY) || 'TENANT'
  );
  const manualAuthEpochRef = useRef(0);

  const setActiveMode = (mode) => {
    const normalized = mode === 'OWNER' ? 'OWNER' : 'TENANT';
    setActiveModeState(normalized);
    localStorage.setItem(MODE_STORAGE_KEY, normalized);
  };

  const fetchMe = async () => {
    const epochAtStart = manualAuthEpochRef.current;
    if (!getAccessToken()) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await axiosClient.get('/auth/me');
      if (manualAuthEpochRef.current === epochAtStart) {
        setUser(data.user);
      }
    } catch {
      if (manualAuthEpochRef.current === epochAtStart) {
        setAccessToken(null);
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Silent health pre-warm so Render/backend wakes up while visitor reads landing/login page
    fetch(`${API_BASE_URL}/health`, { method: 'GET', cache: 'no-store' }).catch(() => {});
    fetchMe();

    const handleWake = (event) => {
      setServerWaking(Boolean(event?.detail?.waking));
    };
    window.addEventListener('saboot:server-waking', handleWake);
    return () => window.removeEventListener('saboot:server-waking', handleWake);
  }, []);

  const login = async (credentials, preferredMode = null) => {
    manualAuthEpochRef.current += 1;
    const { data } = await axiosClient.post('/auth/login', credentials);
    setAccessToken(data.accessToken);
    flushSync(() => {
      setUser(data.user);
      setLoading(false);
      if (preferredMode) {
        setActiveMode(preferredMode);
      }
    });
    return data.user;
  };

  const register = async (payload, preferredMode = 'TENANT') => {
    manualAuthEpochRef.current += 1;
    const { data } = await axiosClient.post('/auth/register', payload);
    setAccessToken(data.accessToken);
    flushSync(() => {
      setUser(data.user);
      setLoading(false);
      setActiveMode(preferredMode);
    });
    return data.user;
  };

  const logout = async () => {
    manualAuthEpochRef.current += 1;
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
        serverWaking,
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
