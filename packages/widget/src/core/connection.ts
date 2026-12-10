/**
 * connection.ts — Socket.IO client wrapper for the /chat namespace.
 * Handles connection lifecycle, room joining, and message streaming.
 */
import { io, Socket } from 'socket.io-client';

export interface MessageChunk {
  conversationId: string;
  chunk: string;
  done: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
  /** Set when a team member wrote the message from the dashboard. */
  senderName?: string;
  sentBy?: 'human';
  metadata?: { senderName?: string; sentBy?: string };
}

export type ChunkCallback = (chunk: string, done: boolean) => void;
export type MessageCallback = (message: ChatMessage) => void;
export type TypingCallback = (userId: string) => void;
export type ErrorCallback = (code: string, message: string) => void;

export class WidgetConnection {
  private socket: Socket | null = null;
  private conversationId: string | null = null;

  constructor(
    private readonly apiBase: string,
    private readonly token: string,
  ) {}

  /** Connect to the /chat namespace and authenticate via handshake */
  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket = io(`${this.apiBase}/chat`, {
        auth: { token: this.token },
        transports: ['websocket'],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionAttempts: 5,
      });

      this.socket.once('connect', () => {
        resolve();
      });

      this.socket.once('connect_error', (err: Error) => {
        reject(new Error(`WebSocket connection failed: ${err.message}`));
      });

      // Handle auth errors from server
      this.socket.on('error', ({ code, message }: { code: string; message: string }) => {
        if (code === 'AUTH_INVALID' || code === 'AUTH_REQUIRED') {
          reject(new Error(`Auth error: ${message}`));
        }
        console.warn(`[Selligent] WS error: ${code} — ${message}`);
      });
    });
  }

  /** Join a conversation room and receive history */
  joinConversation(conversationId: string, onHistory: (messages: ChatMessage[]) => void): void {
    if (!this.socket) return;
    this.conversationId = conversationId;

    this.socket.emit('joinConversation', { conversationId });
    this.socket.once(
      'joined',
      ({ messages }: { conversationId: string; messages: ChatMessage[] }) => {
        onHistory(messages);
      },
    );
  }

  /** Send a user message and stream AI response */
  sendMessage(content: string): void {
    if (!this.socket || !this.conversationId) return;
    this.socket.emit('sendMessage', {
      conversationId: this.conversationId,
      content,
    });
  }

  /** Register handler for incoming AI response chunks */
  onChunk(cb: ChunkCallback): () => void {
    if (!this.socket) return () => {};
    const handler = ({ chunk, done }: MessageChunk) => cb(chunk, done);
    this.socket.on('aiResponseChunk', handler);
    return () => this.socket?.off('aiResponseChunk', handler);
  }

  /** Register handler for when AI response is fully complete */
  onDone(cb: (fullText: string) => void): () => void {
    if (!this.socket) return () => {};
    const handler = ({ fullText }: { conversationId: string; fullText: string }) => cb(fullText);
    this.socket.on('aiResponseDone', handler);
    return () => this.socket?.off('aiResponseDone', handler);
  }

  /** Register handler for new user messages (broadcast from server) */
  onMessage(cb: MessageCallback): () => void {
    if (!this.socket) return () => {};
    const handler = ({ message }: { message: ChatMessage }) => cb(message);
    this.socket.on('messageCreated', handler);
    return () => this.socket?.off('messageCreated', handler);
  }

  /** Register typing indicator handler */
  onTyping(cb: TypingCallback): () => void {
    if (!this.socket) return () => {};
    const handler = ({ userId }: { userId: string }) => cb(userId);
    this.socket.on('typing', handler);
    return () => this.socket?.off('typing', handler);
  }

  /** Emit typing indicator to server */
  emitTyping(): void {
    if (!this.socket || !this.conversationId) return;
    this.socket.emit('typing', { conversationId: this.conversationId });
  }

  /** Disconnect cleanly */
  disconnect(): void {
    if (this.conversationId && this.socket) {
      this.socket.emit('leaveConversation', {
        conversationId: this.conversationId,
      });
    }
    this.socket?.disconnect();
    this.socket = null;
    this.conversationId = null;
  }

  get isConnected(): boolean {
    return this.socket?.connected ?? false;
  }
}
