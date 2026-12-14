import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { API_BASE_URL, getAccessToken } from '../api/axiosClient';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

function resolveSocketTarget() {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL;
  }
  if (typeof API_BASE_URL === 'string' && API_BASE_URL.startsWith('http')) {
    try {
      return new URL(API_BASE_URL).origin;
    } catch {
      return '/';
    }
  }
  return '/';
}

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (!user?.id) {
      if (socket) socket.disconnect();
      setSocket(null);
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setSocket(null);
      return;
    }

    const s = io(resolveSocketTarget(), {
      auth: { token },
      withCredentials: true,
      // Start with HTTP polling handshake before WS upgrade to avoid abrupt Vite WS proxy ECONNRESET tears
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: 3,
      reconnectionDelay: 2500,
      reconnectionDelayMax: 10000,
      timeout: 10000,
    });

    s.on('connect_error', (err) => {
      if (import.meta.env.DEV) {
        console.warn('[Saboot Socket] Standby (backend unreachable):', err.message);
      }
    });

    s.io.on('reconnect_failed', () => {
      if (import.meta.env.DEV) {
        console.warn('[Saboot Socket] Standing by after reconnect attempts.');
      }
    });

    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [user?.id]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}
