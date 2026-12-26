/**
 * AnalyticsGateway — WebSocket gateway for real-time dashboard metric pushes.
 *
 * Namespace: /analytics
 *
 * Clients join tenant rooms to receive live metric updates as they are
 * computed by the aggregation worker every 5 minutes.
 *
 * Server → Client events:
 *   metricsUpdate   { tenantId, metrics: DashboardMetrics, computedAt: string }
 *   snapshotSaved   { tenantId, metricName, value }
 *
 * Client → Server events:
 *   subscribeTenant { tenantId }  — join a tenant room (admin only)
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
import { JwtService } from '@nestjs/jwt';
import type { WsClient, WsServer } from '../../common/types/ws.types';

interface AnalyticsSocketData {
  userId: string;
  tenantId: string;
  role: string;
}

interface JwtPayload {
  sub: string;
  tenantId: string;
  role: string;
}

@WebSocketGateway({
  namespace: '/analytics',
  cors: { origin: '*' },
  transports: ['websocket', 'polling'],
})
export class AnalyticsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: WsServer;

  private readonly logger = new Logger(AnalyticsGateway.name);

  constructor(private readonly jwtService: JwtService) {}

  // ─── Connection lifecycle ─────────────────────────────────────────────────

  async handleConnection(client: WsClient<AnalyticsSocketData>): Promise<void> {
    try {
      const token =
        (client.handshake?.auth?.token as string | undefined) ??
        (
          client.handshake?.headers?.authorization as string | undefined
        )?.replace('Bearer ', '');

      if (!token) {
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify<JwtPayload>(token);
      client.data = {
        userId: payload.sub,
        tenantId: payload.tenantId,
        role: payload.role,
      };

      // Auto-join tenant room
      await client.join(`tenant:${payload.tenantId}`);

      // SaaS admin also joins global room
      if (payload.role === 'saas_admin') {
        await client.join('global');
      }

      this.logger.debug(
        `Analytics WS connected: user=${payload.sub} tenant=${payload.tenantId}`,
      );
    } catch {
      this.logger.warn('Analytics WS: invalid token, disconnecting');
      client.disconnect();
    }
  }

  handleDisconnect(client: WsClient<AnalyticsSocketData>): void {
    this.logger.debug(`Analytics WS disconnected: ${client.id}`);
  }

  // ─── Client events ────────────────────────────────────────────────────────

  @SubscribeMessage('subscribeTenant')
  async handleSubscribeTenant(
    @ConnectedSocket() client: WsClient<AnalyticsSocketData>,
    @MessageBody() data: { tenantId: string },
  ): Promise<void> {
    // Only allow saas_admin to subscribe to other tenants
    if (client.data?.role === 'saas_admin') {
      await client.join(`tenant:${data.tenantId}`);
    }
  }

  // ─── Server-push helpers (called by AnalyticsService) ────────────────────

  /** Push updated metrics to all connected clients in a tenant room. */
  pushMetricsUpdate(tenantId: string, metrics: Record<string, unknown>): void {
    this.server.to(`tenant:${tenantId}`).emit('metricsUpdate', {
      tenantId,
      metrics,
      computedAt: new Date().toISOString(),
    });
  }

  /** Push a single metric snapshot (lightweight real-time update). */
  pushSnapshotSaved(tenantId: string, metricName: string, value: number): void {
    this.server.to(`tenant:${tenantId}`).emit('snapshotSaved', {
      tenantId,
      metricName,
      value,
      timestamp: new Date().toISOString(),
    });
  }

  /** Push global cross-tenant update to saas_admin clients. */
  pushGlobalUpdate(metrics: Record<string, unknown>): void {
    this.server.to('global').emit('globalMetricsUpdate', {
      metrics,
      computedAt: new Date().toISOString(),
    });
  }
}
