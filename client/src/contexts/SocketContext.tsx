import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { config } from '../config';

const SocketContext = createContext<Socket | null>(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useSocket = (): Socket | null => {
  return useContext(SocketContext);
};

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const { user } = useAuth();
  const socketRef = useRef<Socket | null>(null);
  const userId = user?._id || user?.id;

  useEffect(() => {
    const isVercel = window.location.hostname.includes('vercel.app');
    const shouldDisableSocket = import.meta.env.VITE_DISABLE_SOCKET === 'true' || isVercel;

    if (!userId || shouldDisableSocket) {
      if (socketRef.current) {
        socketRef.current.off();
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return;
    }

    const token = localStorage.getItem('token');
    const socketUrl = config.API_URL || undefined;
    const activeSocket = io(socketUrl, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      auth: { token },
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      autoConnect: true,
    });

    activeSocket.on('connect', () => {
      setSocket(activeSocket);
      activeSocket.emit('join_user', userId);
    });

    activeSocket.on('reconnect', () => {
      activeSocket.emit('join_user', userId);
    });

    activeSocket.on('connect_error', (err) => {
      if (!isVercel) {
        console.error('Socket Connection Error:', err.message);
      }
    });

    socketRef.current = activeSocket;

    return () => {
      activeSocket.off();
      activeSocket.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [userId]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
};
