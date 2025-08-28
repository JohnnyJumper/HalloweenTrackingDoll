import { io, Socket } from "socket.io-client";
import { useEffect, useRef, useState } from "react";

type Feed = { url?: string };
type Control = { pan: number; tilt: number };
type Box = { x: number; y: number; w: number; h: number };

const VIEWER_URL =
  import.meta.env.VITE_VIEWER_URL ?? "http://localhost:3000/viewer";

function Devices() {
  const [devices, setDevices] = useState<string[]>([]);
  const feeds = useRef(new Map<string, Feed>()).current;
  const controls = useRef(new Map<string, Control>()).current;
  const boxes = useRef(new Map<string, Box>()).current;
  const canvases = useRef(new Map<string, HTMLCanvasElement>()).current;
  const socketRef = useRef<Socket | null>(null);
  const [, force] = useState(0); // re-render tick

  const draw = async (deviceId: string, ab: ArrayBuffer) => {
    const canvas = canvases.get(deviceId);
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const bmp = await createImageBitmap(new Blob([ab], { type: "image/jpeg" }));
    if (canvas.width !== bmp.width || canvas.height !== bmp.height) {
      canvas.width = bmp.width;
      canvas.height = bmp.height;
    }
    ctx.drawImage(bmp, 0, 0);
    bmp.close();

    const ctrl = controls.get(deviceId);
    if (ctrl) {
      const err = Math.min(
        60,
        Math.abs(ctrl.pan - 90) + Math.abs(ctrl.tilt - 90),
      );
      const hue = 120 - Math.round((err / 60) * 120);
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(6, 6, 160, 42);
      ctx.fillStyle = `hsl(${hue} 90% 60%)`;
      ctx.font =
        "600 16px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.fillText(`pan: ${Math.round(ctrl.pan)}°`, 12, 24);
      ctx.fillText(`tilt: ${Math.round(ctrl.tilt)}°`, 12, 44);
    }
    const box = boxes.get(deviceId);
    if (box) {
      ctx.lineWidth = Math.max(2, Math.round(canvas.width / 200));
      ctx.strokeStyle = "rgba(0, 255, 128, 0.9)";
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.stroke();
    }
  };

  useEffect(() => {
    const sock = io(VIEWER_URL, { transports: ["websocket"] });
    socketRef.current = sock;

    const ensure = (id: string) => {
      if (!feeds.has(id)) feeds.set(id, {});
    };

    sock.on("device_list", (ids: string[]) => {
      ids.forEach(ensure);
      setDevices((prev) => [...new Set([...prev, ...ids])]);
    });

    sock.on("device_up", ({ deviceId }: { deviceId: string }) => {
      ensure(deviceId);
      setDevices((prev) =>
        prev.includes(deviceId) ? prev : [...prev, deviceId],
      );
    });

    sock.on("device_down", ({ deviceId }: { deviceId: string }) => {
      const f = feeds.get(deviceId);
      if (f?.url) URL.revokeObjectURL(f.url);
      feeds.delete(deviceId);
      setDevices((prev) => prev.filter((x) => x !== deviceId));
      force((x) => x + 1);
    });

    sock.on("frame", (deviceId: string, arrayBuffer: ArrayBuffer) => {
      const blob = new Blob([arrayBuffer], { type: "image/jpeg" });
      const url = URL.createObjectURL(blob);
      const f = feeds.get(deviceId) ?? {};
      if (f.url) URL.revokeObjectURL(f.url);
      f.url = url;
      feeds.set(deviceId, f);
      draw(deviceId, arrayBuffer);
    });

    sock.on("control", (deviceId: string, data: Control) => {
      controls.set(deviceId, data);
    });

    sock.on("box", (deviceId: string, data: Box) => {
      boxes.set(deviceId, data);
    });

    return () => {
      sock.close();
      for (const f of feeds.values()) if (f.url) URL.revokeObjectURL(f.url);
    };
  }, []);

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-200">
      <header className="sticky top-0 z-10 border-b border-white/10 bg-neutral-950/80 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 py-4 flex items-center justify-between">
          <h1 className="text-lg md:text-xl font-semibold tracking-tight">
            Doll Feeds
          </h1>
          <div className="text-xs text-white/60">{devices.length} online</div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-4 md:p-6">
        {devices.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {devices.map((id) => {
              return (
                <DeviceCard
                  key={id}
                  deviceId={id}
                  attachCanvas={(el) => {
                    if (el) canvases.set(id, el);
                  }}
                />
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

function DeviceCard({
  deviceId,
  attachCanvas,
}: {
  deviceId: string;
  attachCanvas: (el: HTMLCanvasElement | null) => void;
}) {
  return (
    <div className="group overflow-hidden rounded-2xl bg-neutral-900 ring-1 ring-white/10 shadow-lg">
      <div className="aspect-video w-full bg-neutral-800 relative">
        <canvas ref={attachCanvas} className="w-full h-auto block" />
      </div>
      <div className="flex items-center justify-between p-3">
        <div className="font-mono text-sm text-white/90 truncate">
          {deviceId}
        </div>
        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] uppercase tracking-wide text-white/60">
          live
        </span>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex h-[60vh] items-center justify-center">
      <div className="text-center">
        <div className="mx-auto mb-4 h-14 w-14 rounded-2xl bg-white/5 ring-1 ring-white/10" />
        <h2 className="text-base font-medium text-white/90">
          No devices online
        </h2>
        <p className="mt-1 text-sm text-white/60">
          Waiting for dolls to connect…
        </p>
      </div>
    </div>
  );
}

export default Devices;
