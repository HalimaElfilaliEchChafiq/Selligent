'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { type Socket } from 'socket.io-client';
import { createSocketClient, destroySocketClient } from '@/lib/websocket-client';
import { useAuthStore } from '@/stores/auth.store';
import { useNotificationStore } from '@/stores/notification.store';

interface WebSocketContextValue {
  socket: Socket | null;
  isConnected: boolean;
}

const WebSocketContext = createContext<WebSocketContextValue>({
  socket: null,
  isConnected: false,
});

export function useWebSocketContext() {
  return useContext(WebSocketContext);
}

interface WebSocketProviderProps {
  children: ReactNode;
}

export function WebSocketProvider({ children }: WebSocketProviderProps) {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const { isAuthenticated } = useAuthStore();
  const { addNotification } = useNotificationStore();

  useEffect(() => {
    if (!isAuthenticated) return;

    const socket = createSocketClient('/notifications');
    socketRef.current = socket;

    socket.on('connect', () => setIsConnected(true));
    socket.on('disconnect', () => setIsConnected(false));

    // Notifications pushed by the API (InAppDispatcher emits 'newNotification')
    socket.on(
      'newNotification',
      (payload: { title: string; body?: string; actionUrl?: string }) => {
        addNotification({
          type: 'info',
          title: payload.title,
          message: payload.body ?? '',
          href: payload.actionUrl,
        });
      },
    );

    // Legacy event name kept for compatibility
    socket.on(
      'notification',
      (payload: {
        type: 'info' | 'success' | 'warning' | 'error';
        title: string;
        message: string;
        href?: string;
      }) => {
        addNotification(payload);
      },
    );

    socket.connect();

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('notification');
      socket.off('newNotification');
      destroySocketClient('/notifications');
      setIsConnected(false);
    };
  }, [isAuthenticated, addNotification]);

  return (
    <WebSocketContext.Provider value={{ socket: socketRef.current, isConnected }}>
      {children}
    </WebSocketContext.Provider>
  );
}
