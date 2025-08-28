import { io, Socket } from "socket.io-client";
import jwtEncode from "jwt-encode";
import { useEffect, useRef, useState } from "react";

// Config
const WS_URL = import.meta.env.VITE_DOLL_URL ?? "http://localhost:3000/doll"; // http(s), Socket.IO upgrades to ws/wss
const JWT_SECRET = import.meta.env.JWT_SECRET ?? "secret";

const DEFAULT_DEVICE = (() => {
  const p = new URLSearchParams(location.search).get("deviceId");
  return p || `sim-${crypto.randomUUID().slice(0, 8)}`;
})();

export default function WebcamDollSim() {
  const [deviceId, setDeviceId] = useState(DEFAULT_DEVICE);
  const [connected, setConnected] = useState(false);
  const [fps, setFps] = useState(12); // viewer/inference friendly
  const [quality, setQuality] = useState(0.7); // JPEG quality 0..1
  const [status, setStatus] = useState<"idle" | "starting" | "ready" | "error">(
    "idle",
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const rafId = useRef<number | null>(null);
  const lastSent = useRef(0);

  // Start webcam
  useEffect(() => {
    let stopped = false;
    (async () => {
      try {
        setStatus("starting");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: "user",
          },
          audio: false,
        });
        if (stopped) return;
        const v = videoRef.current ?? document.createElement("video");
        v.autoplay = true;
        v.muted = true;
        v.playsInline = true;
        v.srcObject = stream;
        v.onloadedmetadata = () => {
          v.play();
          setStatus("ready");
        };
        if (!videoRef.current) videoRef.current = v;
      } catch (e) {
        console.error(e);
        setStatus("error");
      }
    })();

    return () => {
      stopped = true;
      const v = videoRef.current;
      const s = v?.srcObject as MediaStream | null;
      s?.getTracks().forEach((t) => t.stop());
      videoRef.current = null;
    };
  }, []);

  function connect() {
    if (socketRef.current?.connected) return;
    const payload = {
      sub: deviceId,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 60 * 60, // 1h expiry
    };
    const token = jwtEncode(payload, JWT_SECRET);
    const sock = io(WS_URL, {
      transports: ["websocket"],
      query: { deviceId, token },
    });
    sock.on("connect", () => setConnected(true));
    sock.on("disconnect", () => setConnected(false));
    sock.on("connect_error", (err) => console.error("ws error", err));
    // Optional: listen control back from server
    sock.on("control", (msg) => console.log("control", msg));
    socketRef.current = sock;
    startLoop();
  }

  function disconnect() {
    stopLoop();
    socketRef.current?.close();
    socketRef.current = null;
    setConnected(false);
  }

  function startLoop() {
    stopLoop();
    const loop = () => {
      rafId.current = requestAnimationFrame(loop);
      const v = videoRef.current;
      const c = canvasRef.current;
      const sock = socketRef.current;
      if (!v || !c || !sock?.connected) return;

      // Throttle by FPS
      const interval = 1000 / fps;
      const now = performance.now();
      if (now - lastSent.current < interval) return;
      lastSent.current = now;

      // Draw and encode
      const w = 320,
        h = 240; // QVGA keeps bandwidth and CPU low
      if (c.width !== w) {
        c.width = w;
        c.height = h;
      }
      const ctx = c.getContext("2d", { alpha: false });
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, w, h);
      c.toBlob(
        (blob) => {
          if (!blob) return;
          blob.arrayBuffer().then((ab) => {
            // emit binary JPEG
            sock.emit("frame", ab); // server @SubscribeMessage('frame') Buffer
          });
        },
        "image/jpeg",
        quality,
      );
    };
    rafId.current = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId.current != null) cancelAnimationFrame(rafId.current);
    rafId.current = null;
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-200">
      <header className="border-b border-white/10 bg-neutral-950/80 backdrop-blur">
        <div className="mx-auto max-w-4xl px-4 py-3 flex items-center justify-between">
          <h1 className="text-lg font-semibold">Doll Simulator</h1>
          <div className="text-xs text-white/60">
            {connected ? "connected" : "disconnected"}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl p-4 grid gap-4 md:grid-cols-[1fr,320px]">
        <div className="rounded-2xl overflow-hidden ring-1 ring-white/10 bg-neutral-900">
          <div className="aspect-video bg-neutral-800">
            <video ref={videoRef} className="h-full w-full object-contain" />
            <canvas ref={canvasRef} className="hidden" />
          </div>
          <div className="p-3 border-t border-white/10 flex items-center justify-between">
            <div className="font-mono text-sm text-white/80 truncate">
              {deviceId}
            </div>
            <span
              className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full ${status === "ready" ? "bg-emerald-500/10 text-emerald-300" : "bg-white/5 text-white/60"}`}
            >
              {status}
            </span>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl ring-1 ring-white/10 bg-neutral-900 p-4">
            <div className="text-sm mb-2 text-white/80">Connection</div>
            <label className="block text-xs text-white/60 mb-1">
              Device ID
            </label>
            <input
              className="w-full rounded-lg bg-neutral-800 border border-white/10 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-white/10"
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              disabled={connected}
            />
            <div className="mt-3 flex gap-2">
              <button
                onClick={connect}
                disabled={connected || status !== "ready"}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-sm disabled:opacity-50"
              >
                Connect
              </button>
              <button
                onClick={disconnect}
                disabled={!connected}
                className="rounded-lg bg-neutral-700 hover:bg-neutral-600 px-3 py-2 text-sm disabled:opacity-50"
              >
                Disconnect
              </button>
            </div>
          </div>

          <div className="rounded-2xl ring-1 ring-white/10 bg-neutral-900 p-4">
            <div className="text-sm mb-2 text-white/80">Stream</div>
            <label className="block text-xs text-white/60 mb-1">
              FPS: {fps}
            </label>
            <input
              type="range"
              min={2}
              max={24}
              value={fps}
              onChange={(e) => setFps(parseInt(e.target.value))}
              className="w-full"
            />
            <label className="block text-xs text-white/60 mt-3 mb-1">
              JPEG Quality: {quality.toFixed(2)}
            </label>
            <input
              type="range"
              min={0.2}
              max={0.95}
              step={0.05}
              value={quality}
              onChange={(e) => setQuality(parseFloat(e.target.value))}
              className="w-full"
            />
            <p className="mt-3 text-xs text-white/50">
              Opens multiple tabs with different <code>?deviceId=…</code> to
              simulate many dolls.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
