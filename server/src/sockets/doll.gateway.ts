import {
  WebSocketGateway,
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Namespace, Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DollSocket } from './doll.events';
import { WorkerPoolService } from '../inference/worker-pool.service';
import { PID } from './pid';
import { Control, InferenceResult } from 'src/inference/types';

@WebSocketGateway({
  // namespace: '/doll',
  transports: ['polling', 'websocket'],
  cors: { origin: '*' },
  // allowEIO3: true,
  maxHttpBufferSize: 5 * 1024 * 1024,
})
export class DollGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(DollGateway.name);
  private devices = new Map<string, DollSocket>();
  private lastEmitMs = new Map<string, number>();
  private latestFrame = new Map<string, Buffer>();

  private readonly minIntervalMs = 80; // ~12.5 FPS to viewers

  pidPan = new PID({
    kp: 0.08,
    ki: 0.0005,
    kd: 0.12,
    clamp: [-30, 30],
    integralClamp: [-300, 300],
    deadband: 3,
    derivativeAlpha: 0.2,
    angleRange: [0, 180],
    startAngle: 90,
    maxStep: 8,
    invertError: false,
  });
  pidTilt = new PID({
    kp: 0.1,
    ki: 0.0005,
    kd: 0.1,
    clamp: [-30, 30],
    integralClamp: [-300, 300],
    deadband: 3,
    derivativeAlpha: 0.2,
    angleRange: [0, 180],
    startAngle: 90,
    maxStep: 8,
    invertError: false,
  });

  @WebSocketServer()
  private readonly io: Server;

  constructor(
    private readonly configService: ConfigService,
    private readonly workerPool: WorkerPoolService,
  ) {}

  afterInit() {
    // engine-level error during handshake
    this.io.engine.on('connection_error', (err: any) => {
      this.logger.warn('engine connection_error', {
        code: err.code,
        message: err.message,
        context: err.context,
      });
    });
    // see transport / close reason
    this.io.on('connection', (sock) => {
      this.logger.log('conn', { id: sock.id, via: sock.conn.transport.name });
      sock.conn.on('close', (reason) =>
        this.logger.warn('close', { id: sock.id, reason }),
      );
    });
  }

  handleConnection(client: DollSocket) {
    this.logger.log(`in: ${client.id} t=${client.conn.transport.name}`, {
      query: client.handshake.query,
    });
    client.conn.on('close', (reason) => console.warn(`close ${reason}`));
    const { deviceId, token } = client.handshake.query;

    if (
      !deviceId ||
      typeof deviceId !== 'string' ||
      !token ||
      typeof token !== 'string'
    ) {
      this.logger.warn('failed to receive proper data from handshake', {
        deviceId,
        token,
        query: client.handshake.query,
      });
      client.disconnect(true);
      return;
    }

    if (this.devices.get(deviceId)) return;
    this.logger.log('Connecting new device', { deviceId });
    client.data.deviceId = deviceId;
    void client.join(deviceId);
    this.devices.set(deviceId, client);
    this.io.of('/viewer').to('all').emit('device_up', { deviceId });
    client.emit('server_ready', { ok: true });
  }

  handleDisconnect(client: DollSocket) {
    const id = client.data.deviceId;
    if (!id) return;
    this.logger.log('Disconnecting device', { deviceId: id });
    this.devices.delete(id);
    this.io.of('/viewer').to('all').emit('device_down', { deviceId: id });
  }

  private getControls(inference: InferenceResult | null) {
    if (!inference) {
      return { pan: 90, tilt: 45 }; // placeholder
    }
    const centerX = inference.width / 2;
    const centerY = inference.height / 2;
    const errX = centerX - inference.cx;
    const errY = centerY - inference.cy;

    const dx = this.pidPan.step(errX);
    const dy = this.pidTilt.step(errY);
    return { pan: dx, tilt: dy };
  }

  @SubscribeMessage('frame')
  async onFrame(
    @MessageBody() buf: Buffer,
    @ConnectedSocket() client: DollSocket,
  ) {
    const id = client.data.deviceId;
    this.logger.debug(`Recieved frame from ${id}`);

    const inference = await this.workerPool.enqueue(buf).catch((er) => null);
    const control = this.getControls(inference);
    client.emit('control', control);
    this.io.of('/viewer').to('all').emit('control', id, control);
    this.io.of('/viewer').to('all').emit('box', id, inference?.bbox);
    // cache latest frame
    this.latestFrame.set(id, buf);

    const lastEmit = this.lastEmitMs.get(id) ?? 0;
    const now = Date.now();
    if (lastEmit + this.minIntervalMs > now) return;
    this.lastEmitMs.set(id, now);

    // Broadcast to viewers
    this.io.of('/viewer').to('all').emit('frame', id, buf);
  }

  public getSnapshotList() {
    return [...this.latestFrame.entries()].map(([deviceId, jpeg]) => ({
      deviceId,
      jpeg,
    }));
  }

  private verifyJWT(token: string) {
    const secret = this.configService.getOrThrow<string>('JWT_SECRET');
    try {
      jwt.verify(token, secret);
    } catch (err) {
      return false;
    }
    return true;
  }
}
