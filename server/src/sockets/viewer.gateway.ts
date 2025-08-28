import { WebSocketGateway, OnGatewayConnection } from '@nestjs/websockets';
import { Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { DollGateway } from './doll.gateway';

@WebSocketGateway({
  namespace: '/viewer',
  transports: ['websocket'],
  cors: { origin: '*' },
})
export class ViewerGateway implements OnGatewayConnection {
  private readonly logger = new Logger(ViewerGateway.name);
  constructor(private readonly dolls: DollGateway) {}

  async handleConnection(client: Socket) {
    await client.join('all');
    this.logger.log('Viewer connected');

    const snapshots = this.dolls.getSnapshotList();
    this.logger.log('Emitting device list');
    client.emit(
      'device_list',
      snapshots.map((s) => s.deviceId),
    );

    this.logger.log('Emitting latest frame');
    for (const snap of snapshots) {
      client.emit('frame', snap.deviceId, snap.jpeg);
    }
  }
}
