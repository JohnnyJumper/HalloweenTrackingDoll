import { DefaultEventsMap, Socket } from 'socket.io';

export interface DollListenEvents {
  frame: (buf: Buffer) => void;
  heartbeat: (ts: number) => void;
}

export interface DollEmitEvents {
  control: (data: { pan: number; tilt: number }) => void;
  ack: (ok: boolean) => void;
  server_ready: (data: { ok: boolean }) => void;
}
/* eslint-disable-next-line */
export interface DollServerEvents extends DefaultEventsMap {}

export interface DollSocketData {
  deviceId: string;
}

export type DollSocket = Socket<
  DollListenEvents,
  DollEmitEvents,
  DollServerEvents,
  DollSocketData
>;
