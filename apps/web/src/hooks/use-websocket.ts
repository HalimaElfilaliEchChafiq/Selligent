'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { type Socket } from 'socket.io-client';
import {
  createSocketClient,
  destroySocketClient,
  type SocketNamespace,
} from '@/lib/websocket-client';

interface UseWebSocketOptions {
  namespace?: SocketNamespace;
  autoConnect?: boolean;
}

interface UseWebSocketReturn {
  socket: Socket | null;
  isConnected: boolean;
  connect: () => void;
  disconnect: () => void;
  emit: (event: string, data?: unknown) => void;
}

export function useWebSocket({
  namespace = '/notifications',
  autoConnect = true,
}: UseWebSocketOptions = {}): UseWebSocketReturn {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const socket = createSocketClient(namespace);
    socketRef.current = socket;

    const handleConnect = () => setIsConnected(true);
    const handleDisconnect = () => setIsConnected(false);

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);

    if (autoConnect && !socket.connected) {
      socket.connect();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      destroySocketClient(namespace);
    };
  }, [namespace, autoConnect]);

  const connect = useCallback(() => {
    socketRef.current?.connect();
  }, []);

  const disconnect = useCallback(() => {
    socketRef.current?.disconnect();
  }, []);

  const emit = useCallback((event: string, data?: unknown) => {
    socketRef.current?.emit(event, data);
  }, []);

  return {
    socket: socketRef.current,
    isConnected,
    connect,
    disconnect,
    emit,
  };
}
