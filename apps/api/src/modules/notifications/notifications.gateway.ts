/**
 * NotificationsGateway — Socket.IO WebSocket gateway for real-time in-app notifications.
 *
 * Namespace: /notifications
 *
 * Authentication: JWT verified manually in handleConnection() (same pattern as /chat gateway).
 *
 * Room isolation: Each authenticated user auto-joins a personal room 'user:<userId>'.
 * The InAppDispatcher calls emitToUser() to push notifications in real-time.
 *
 * Server → Client events:
 *   newNotification   { id, title, body, actionUrl, metadata, createdAt }
 *   unreadCount       { count: number }
 */
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger, Inject, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { NotificationsService } from './notifications.service';
import type { WsClient, WsServer } from '../../common/types/ws.types';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SocketUser {
  id: string;
  tenantId: string;
  role: string;
}

// ─── Gateway ──────────────────────────────────────────────────────────────────

@WebSocketGateway({
  namespace: '/notifications',
  cors: {
    origin: '*',
    credentials: true,
  },
})
export class NotificationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  private server!: WsServer;

  private readonly logger = new Logger(NotificationsGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationsService: NotificationsService,
  ) {}

  // ─── Connection lifecycle ────────────────────────────────────────────────

  async handleConnection(
    client: WsClient<{ user: SocketUser }>,
  ): Promise<void> {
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

      // Attach user context to the socket
      client.data = {
        user: {
          id: payload.sub,
          tenantId: payload.tenantId,
          role: payload.role,
        } satisfies SocketUser,
      };

      // Auto-join the user's personal notification room
      const userRoom = `user:${payload.sub}`;
      await client.join(userRoom);

      this.logger.log(
        `WS /notifications connected: user ${payload.sub} (tenant ${payload.tenantId}) — socket ${client.id}`,
      );

      // Send current unread count on connect
      const unreadCount = await this.notificationsService.getUnreadCount(
        payload.tenantId,
        payload.sub,
      );
      client.emit('unreadCount', { count: unreadCount });
    } catch (err: unknown) {
      this.logger.warn(
        `WS /notifications connection rejected: ${(err as Error).message}`,
      );
      client.emit('error', {
        code: 'AUTH_INVALID',
        message: 'Invalid or expired token',
      });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: WsClient<{ user: SocketUser }>): void {
    const userId = client.data?.user?.id ?? 'unknown';
    this.logger.log(
      `WS /notifications disconnected: user ${userId} — socket ${client.id}`,
    );
  }

  // ─── Public API (called by InAppDispatcher) ──────────────────────────────

  /**
   * Emit an event to a specific user's personal notification room.
   * If the user is not connected, the event is silently dropped
   * (the notification is already persisted in the DB).
   */
  emitToUser(userId: string, event: string, data: unknown): void {
    const userRoom = `user:${userId}`;
    if (this.server) {
      this.server.to(userRoom).emit(event, data);
    }
  }

  /**
   * Emit an updated unread count to a specific user.
   * Called after mark-read operations or new notification delivery.
   */
  emitUnreadCount(userId: string, count: number): void {
    this.emitToUser(userId, 'unreadCount', { count });
  }
}
