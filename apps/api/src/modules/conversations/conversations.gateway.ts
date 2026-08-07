/**
 * ConversationsGateway — Socket.IO WebSocket gateway for real-time chat.
 *
 * Namespace: /chat
 *
 * Authentication: JWT verified manually in handleConnection() — Passport guards
 * do NOT intercept WebSocket connections in NestJS.
 *
 * Room isolation: Each conversation is a Socket.IO room named by its UUID.
 * Only sockets that have joined a room receive its events.
 *
 * AI streaming: AiService.processMessageStream() yields StreamChunk tokens.
 * Each text chunk is emitted as 'aiResponseChunk' while streaming.
 * When done, 'aiResponseDone' is emitted with the full accumulated response.
 *
 * Client → Server events:
 *   joinConversation  { conversationId }
 *   sendMessage       { conversationId, content }
 *   typing            { conversationId }
 *   leaveConversation { conversationId }
 *
 * Server → Client events:
 *   joined            { conversationId, messages[] }
 *   messageCreated    { message }
 *   aiResponseChunk   { conversationId, chunk: string, done: false }
 *   aiResponseDone    { conversationId, fullText: string }
 *   typing            { conversationId, userId }
 *   error             { code: string, message: string }
 */
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import { ConversationsService } from './conversations.service';
import { AiService } from '../ai/ai.service';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { MessageRole } from './entities/message.entity';

// ─── Types ────────────────────────────────────────────────────────────────────
// NestJS WebSocket socket type. Using `any` avoids the socket.io direct import
// which requires a separate tsconfig resolution step. The runtime type is the
// standard socket.io Socket object — all methods (join, leave, emit, to) work.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type WsClient = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type WsServer = any;

interface SocketUser {
  id: string;
  tenantId: string;
  role: string;
}

// ─── Gateway ──────────────────────────────────────────────────────────────────

@WebSocketGateway({
  namespace: '/chat',
  cors: {
    origin: '*',
    credentials: true,
  },
})
export class ConversationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  private server!: WsServer;

  private readonly logger = new Logger(ConversationsGateway.name);

  constructor(
    private readonly conversationsService: ConversationsService,
    private readonly aiService: AiService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  // ─── Connection lifecycle ────────────────────────────────────────────────

  async handleConnection(client: WsClient): Promise<void> {
    try {
      // Extract token from Socket.IO handshake auth or query
      const token =
        (client.handshake?.auth as Record<string, string> | undefined)?.token ??
        (client.handshake?.query?.token as string | undefined);

      if (!token) {
        client.emit('error', {
          code: 'AUTH_REQUIRED',
          message: 'Authentication token required',
        });
        client.disconnect(true);
        return;
      }

      // Manually verify the JWT (Passport guards don't apply to WS)
      const secret =
        this.configService.get<string>('jwt.accessSecret') ??
        this.configService.get<string>('JWT_ACCESS_SECRET') ??
        '';

      const payload = this.jwtService.verify<JwtPayload>(token, { secret });

      // Attach user context to the socket for subsequent handlers
      client.data = {
        user: {
          id: payload.sub,
          tenantId: payload.tenantId,
          role: payload.role,
        } satisfies SocketUser,
      };

      this.logger.log(
        `WS connected: user ${payload.sub} (tenant ${payload.tenantId}) — socket ${client.id as string}`,
      );
    } catch (err: unknown) {
      this.logger.warn(
        `WS connection rejected (invalid token): ${(err as Error).message}`,
      );
      client.emit('error', {
        code: 'AUTH_INVALID',
        message: 'Invalid or expired token',
      });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: WsClient): void {
    const userId =
      (client.data?.user as SocketUser | undefined)?.id ?? 'unknown';
    this.logger.log(
      `WS disconnected: user ${userId} — socket ${client.id as string}`,
    );
  }

  // ─── joinConversation ────────────────────────────────────────────────────

  @SubscribeMessage('joinConversation')
  async handleJoinConversation(
    @ConnectedSocket() client: WsClient,
    @MessageBody() data: { conversationId: string },
  ): Promise<void> {
    const { conversationId } = data;
    const user = client.data?.user as SocketUser | undefined;

    if (!user) {
      client.emit('error', {
        code: 'AUTH_REQUIRED',
        message: 'Not authenticated',
      });
      return;
    }

    // Tenant isolation: verify this conversation belongs to the user's tenant
    const hasAccess = await this.conversationsService.validateAccess(
      conversationId,
      user.tenantId,
    );

    if (!hasAccess) {
      client.emit('error', {
        code: 'ACCESS_DENIED',
        message: 'Conversation not found or access denied',
      });
      return;
    }

    // Join the Socket.IO room
    await client.join(conversationId);
    this.logger.log(
      `User ${user.id} joined conversation room ${conversationId}`,
    );

    // Load recent message history
    const messages = await this.conversationsService.getRecentMessages(
      conversationId,
      20,
    );

    client.emit('joined', { conversationId, messages });
  }

  // ─── sendMessage ─────────────────────────────────────────────────────────

  @SubscribeMessage('sendMessage')
  async handleSendMessage(
    @ConnectedSocket() client: WsClient,
    @MessageBody() data: { conversationId: string; content: string },
  ): Promise<void> {
    const { conversationId, content } = data;
    const user = client.data?.user as SocketUser | undefined;

    if (!user) {
      client.emit('error', {
        code: 'AUTH_REQUIRED',
        message: 'Not authenticated',
      });
      return;
    }

    // Basic input validation
    if (
      !content ||
      typeof content !== 'string' ||
      content.trim().length === 0
    ) {
      client.emit('error', {
        code: 'INVALID_MESSAGE',
        message: 'Message content cannot be empty',
      });
      return;
    }

    // Verify tenant access
    const hasAccess = await this.conversationsService.validateAccess(
      conversationId,
      user.tenantId,
    );
    if (!hasAccess) {
      client.emit('error', {
        code: 'ACCESS_DENIED',
        message: 'Conversation not found or access denied',
      });
      return;
    }

    // Persist user message
    const userMessage = await this.conversationsService.addMessage(
      conversationId,
      user.tenantId,
      MessageRole.USER,
      content.trim(),
    );

    // Broadcast user message to all room participants
    this.server
      .to(conversationId)
      .emit('messageCreated', { message: userMessage });

    // Stream AI response
    let fullText = '';
    try {
      const stream = this.aiService.processMessageStream({
        tenantId: user.tenantId,
        conversationId,
        userMessage: content.trim(),
      });

      for await (const chunk of stream) {
        if (chunk.type === 'text') {
          fullText += chunk.content;
          this.server.to(conversationId).emit('aiResponseChunk', {
            conversationId,
            chunk: chunk.content,
            done: false,
          });
        }
      }

      // Signal streaming complete
      this.server.to(conversationId).emit('aiResponseDone', {
        conversationId,
        fullText,
      });
    } catch (err: unknown) {
      this.logger.error(
        `AI processing failed for conversation ${conversationId}: ${(err as Error).message}`,
        (err as Error).stack,
      );

      const fallback =
        'I apologize — I encountered an error processing your message. Please try again.';

      this.server.to(conversationId).emit('aiResponseChunk', {
        conversationId,
        chunk: fallback,
        done: false,
      });
      this.server.to(conversationId).emit('aiResponseDone', {
        conversationId,
        fullText: fallback,
      });

      // Persist the error response so history is complete
      await this.conversationsService.addMessage(
        conversationId,
        user.tenantId,
        MessageRole.ASSISTANT,
        fallback,
        { model: 'error-fallback' },
      );
    }
  }

  // ─── typing ─────────────────────────────────────────────────────────────

  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: WsClient,
    @MessageBody() data: { conversationId: string },
  ): void {
    const { conversationId } = data;
    const user = client.data?.user as SocketUser | undefined;

    if (!user) return;

    // Broadcast to all OTHER clients in room (not the sender)
    client.to(conversationId).emit('typing', {
      conversationId,
      userId: user.id,
    });
  }

  // ─── leaveConversation ───────────────────────────────────────────────────

  @SubscribeMessage('leaveConversation')
  async handleLeaveConversation(
    @ConnectedSocket() client: WsClient,
    @MessageBody() data: { conversationId: string },
  ): Promise<void> {
    const { conversationId } = data;
    const user = client.data?.user as SocketUser | undefined;

    await client.leave(conversationId);
    this.logger.log(
      `User ${user?.id ?? 'unknown'} left conversation room ${conversationId}`,
    );
  }
}
