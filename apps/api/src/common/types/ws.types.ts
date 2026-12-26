/**
 * Minimal Socket.IO typings used by the gateways.
 * socket.io is only a transitive dependency (via @nestjs/platform-socket.io),
 * so its own types cannot be imported directly under pnpm.
 */
export interface WsEmitter {
  emit(event: string, payload?: unknown): boolean;
}

export interface WsServer {
  to(room: string): WsEmitter;
}

export interface WsClient<TData = Record<string, unknown>> {
  id: string;
  data: Partial<TData>;
  handshake?: {
    auth?: Record<string, unknown>;
    query?: Record<string, unknown>;
    headers?: Record<string, string | string[] | undefined>;
  };
  emit(event: string, payload?: unknown): boolean;
  to(room: string): WsEmitter;
  join(room: string): Promise<void> | void;
  leave(room: string): Promise<void> | void;
  disconnect(close?: boolean): unknown;
}
