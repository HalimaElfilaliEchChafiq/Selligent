import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores/auth.store';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3001';

export type SocketNamespace =
  '/conversations' | '/notifications' | '/pipeline' | '/presence' | '/analytics';

// Cache active socket instances by namespace
const socketCache = new Map<string, Socket>();

/**
 * Creates (or returns a cached) Socket.IO client for a given namespace.
 * Automatically attaches the current JWT as a connection auth token.
 */
export function createSocketClient(namespace: SocketNamespace = '/notifications'): Socket {
  if (socketCache.has(namespace)) {
    return socketCache.get(namespace)!;
  }

  const { tokens } = useAuthStore.getState();

  const socket = io(`${WS_URL}${namespace}`, {
    auth: { token: tokens?.accessToken ?? '' },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 5_000,
    autoConnect: false, // Connect explicitly via socket.connect()
  });

  // Refresh token on reconnect attempts
  socket.on('connect_error', (err) => {
    if (err.message === 'unauthorized') {
      const { tokens: freshTokens } = useAuthStore.getState();
      if (freshTokens?.accessToken) {
        socket.auth = { token: freshTokens.accessToken };
        socket.connect();
      }
    }
  });

  socketCache.set(namespace, socket);
  return socket;
}

/**
 * Disconnects and removes a cached socket instance.
 */
export function destroySocketClient(namespace: SocketNamespace): void {
  const socket = socketCache.get(namespace);
  if (socket) {
    socket.disconnect();
    socketCache.delete(namespace);
  }
}

/**
 * Disconnects all cached socket instances (e.g. on logout).
 */
export function destroyAllSockets(): void {
  socketCache.forEach((socket) => socket.disconnect());
  socketCache.clear();
}
