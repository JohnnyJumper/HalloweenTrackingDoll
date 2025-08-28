import { parentPort } from 'worker_threads';
import * as tf from '@tensorflow/tfjs-node';
import * as coco from '@tensorflow-models/coco-ssd';

let modelPromise: Promise<coco.ObjectDetection>;

async function getModel() {
  if (!modelPromise) modelPromise = coco.load({ base: 'lite_mobilenet_v2' });
  return modelPromise;
}

parentPort!.on(
  'message',
  async ({ id, jpeg }: { id: string; jpeg: ArrayBuffer }) => {
    const model = await getModel();
    const buf = Buffer.from(jpeg);
    const img = tf.node.decodeImage(buf, 3) as tf.Tensor3D;
    const [height, width] = img.shape;
    const preds = await model.detect(img);
    img.dispose();

    const people = preds.filter((p) => p.class === 'person');
    if (!people.length) {
      parentPort!.postMessage({ id, result: null });
      return;
    }

    const largest = people.reduce((a, b) =>
      a.bbox[2] * a.bbox[3] > b.bbox[2] * b.bbox[3] ? a : b,
    );
    const [x, y, w, h] = largest.bbox;
    const cx = x + w / 2;
    const cy = y + h / 2;

    parentPort!.postMessage({
      id,
      result: { cx, cy, width, height, bbox: { x, y, w, h } },
    });
  },
);
