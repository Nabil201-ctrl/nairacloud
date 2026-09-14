import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import Redis from 'ioredis';
import { REDIS_KEYS, WS_EVENTS, corsOrigins, type JwtPayload } from '@nairacloud/common';
import { REDIS, REDIS_SUB } from '@nairacloud/domain';
import { Inject } from '@nestjs/common';
import { WS_CHANNEL, type RealtimeMessage } from '@nairacloud/domain';

@WebSocketGateway({
  namespace: '/ws',
  cors: { origin: true, credentials: true },
})
export class EventsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(EventsGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(REDIS_SUB) private readonly sub: Redis,
  ) {}

  afterInit(server: Server) {
    const origins = corsOrigins(this.config.get('CORS_ORIGINS', ''));
    const engine = (server as any).engine;
    if (engine?.opts) {
      engine.opts.cors = { origin: origins.length ? origins : true, credentials: true };
    }
    void this.sub.subscribe(WS_CHANNEL);
    this.sub.on('message', (channel, raw) => {
      if (channel !== WS_CHANNEL) return;
      try {
        const msg = JSON.parse(raw) as RealtimeMessage;
        if (msg.room) this.server.to(msg.room).emit(msg.event, msg.data);
        else this.server.emit(msg.event, msg.data);
      } catch (err) {
        this.logger.warn(`bad realtime payload: ${err}`);
      }
    });
    this.logger.log('WS gateway subscribed to Redis nc:ws');
  }

  async handleConnection(client: Socket) {
    try {
      const user = await this.authenticate(client);
      client.data.user = user;
      await client.join(`user:${user.sub}`);
      if (user.role === 'ADMIN' || user.role === 'SUPPORT') {
        await client.join('admin');
      }
      client.emit('ready', { userId: user.sub, role: user.role });
    } catch {
      client.emit('error', { code: 'UNAUTHORIZED', message: 'Invalid socket auth' });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`disconnect ${client.id}`);
  }

  @SubscribeMessage(WS_EVENTS.CONSOLE_SUBSCRIBE)
  async consoleSubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { instanceId: string; token: string },
  ) {
    const raw = await this.redis.get(REDIS_KEYS.consoleToken(body.token));
    if (!raw) {
      client.emit('error', { code: 'CONSOLE_TOKEN_INVALID', message: 'Console token expired' });
      return;
    }
    const parsed = JSON.parse(raw) as { instanceId: string; userId: string };
    const user = client.data.user as JwtPayload;
    if (parsed.instanceId !== body.instanceId || parsed.userId !== user.sub) {
      if (user.role !== 'ADMIN') {
        client.emit('error', { code: 'FORBIDDEN', message: 'Not allowed' });
        return;
      }
    }
    await client.join(`console:${body.instanceId}`);
    client.emit(WS_EVENTS.INSTANCE_PROVISIONING_PROGRESS, {
      instanceId: body.instanceId,
      step: 'console-attached',
    });
  }

  @SubscribeMessage(WS_EVENTS.CONSOLE_INPUT)
  consoleInput(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { instanceId: string; data: string },
  ) {
    this.server.to(`console:${body.instanceId}`).emit(WS_EVENTS.CONSOLE_DATA, {
      instanceId: body.instanceId,
      data: body.data,
    });
  }

  private async authenticate(client: Socket): Promise<JwtPayload> {
    const fromAuth = client.handshake.auth?.token as string | undefined;
    const header = client.handshake.headers.authorization;
    const cookieHeader = client.handshake.headers.cookie ?? '';
    const cookieName = this.config.get('COOKIE_ACCESS', 'nc_access');
    const fromCookie = cookieHeader
      .split(';')
      .map((p) => p.trim())
      .find((p) => p.startsWith(`${cookieName}=`))
      ?.split('=')[1];
    const token =
      fromAuth ??
      (header?.startsWith('Bearer ') ? header.slice(7) : undefined) ??
      fromCookie;
    if (!token) throw new Error('no token');
    return this.jwt.verifyAsync<JwtPayload>(token, {
      secret: this.config.getOrThrow('JWT_ACCESS_SECRET'),
    });
  }
}
