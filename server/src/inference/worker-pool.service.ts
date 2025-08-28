import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Worker } from 'worker_threads';
import { cpus } from 'os';
import { join } from 'path';
import { InferenceResult } from './types';

interface Pending {
  resolve: (v: InferenceResult) => void;
  reject: (err: unknown) => void;
  timer?: NodeJS.Timeout;
}

@Injectable()
export class WorkerPoolService implements OnModuleInit, OnModuleDestroy {
  private workers: Worker[] = [];
  private next = 0;
  private pendings: Map<Worker, Map<string, Pending>> = new Map();

  onModuleInit() {
    const n = Math.max(1, Math.min(4, cpus().length - 1));
    for (let i = 0; i < n; i++) {
      this.spawn();
    }
  }

  onModuleDestroy() {
    for (const w of this.workers) w.terminate();
  }

  private spawn() {
    const w = new Worker(join(__dirname, 'inference.worker.js'));
    this.workers.push(w);

    const map = new Map<string, Pending>();
    this.pendings.set(w, map);

    w.on('message', (msg: { id: string; result: InferenceResult }) => {
      const p = map.get(msg.id);
      if (!p) return;
      map.delete(msg.id);
      if (p.timer) clearTimeout(p.timer);
      p.resolve(msg.result);
    });

    w.on('error', (err) => {
      for (const [, p] of map) {
        if (p.timer) clearTimeout(p.timer);
        p.reject(err);
      }
      map.clear();
    });

    w.on('exit', (code) => {
      for (const [, p] of map) {
        if (p.timer) clearTimeout(p.timer);
        p.reject(new Error(`worker exited ${code}`));
      }
      map.clear();
    });
  }

  enqueue(jpeg: Buffer, timeoutMs = 10500): Promise<InferenceResult | null> {
    const worker = this.workers[this.next++ % this.workers.length];
    const map = this.pendings.get(worker);
    if (!map) {
      throw new Error('no mapping for worker');
    }

    return new Promise((resolve, reject) => {
      const id = Math.random().toString(36).slice(2);
      const timer = setTimeout(() => {
        map.delete(id);
        reject(new Error('inference timeout'));
      }, timeoutMs);

      map.set(id, { resolve, reject, timer });

      const arrayBuffer: ArrayBuffer = new ArrayBuffer(jpeg.byteLength);
      new Uint8Array(arrayBuffer).set(jpeg);
      worker.postMessage({ id, jpeg: arrayBuffer }, [arrayBuffer]);
    });
  }
}
