# Halloween Project Server

This package contains the core server logic for the Halloween project, which controls socket connections and inference processing via worker processes.

## Project Overview

The server acts as the central hub for scary-looking dolls equipped with cameras and ESP32 chips. These dolls connect to the server over sockets, sending video streams for inference. The server processes the video using separate worker processes and sends back instructions to control the doll's camera and head movements.

## Architecture and Scalability

- **Modular Worker Pool:** The inference logic runs in isolated worker processes, allowing for parallel processing and better CPU utilization.
- **Socket Management:** Efficient socket connection handling enables real-time communication with multiple dolls simultaneously.
- **Scalable Design:** The architecture supports scaling horizontally by adding more worker processes or server instances to handle increased load.

## Development Setup

1. Install dependencies:

```bash
pnpm install
```

2. Run the server in development mode with hot-reloading:

```bash
pnpm run start:dev
```

3. The server listens for socket connections from dolls and manages inference workers automatically.

## Websocket Events and Data Flow

### Doll to Server

- `frame`: Sends video frame buffer for inference.

### Server to Doll

- `control`: Sends pan and tilt control commands to move the camera and head.

### Server to Viewers

- `device_up`: Notifies when a doll connects.
- `device_down`: Notifies when a doll disconnects.
- `device_list`: Sends list of connected dolls on viewer connection.
- `frame`: Sends latest video frame buffer per doll.
- `control`: Sends control commands per doll.
- `box`: Sends inference bounding box per doll.

## Inference Worker Pool

- The server uses a pool of worker processes to run inference in parallel.
- Each worker runs TensorFlow COCO-SSD model to detect people in video frames.
- The largest detected person bounding box center is used to calculate pan and tilt controls.
- The worker pool manages request timeouts and load balancing across workers.

## Additional Details

- JWT tokens are used to authenticate dolls on connection.
- PID controllers smooth the pan and tilt control commands.
- The server caches the latest video frames for viewers.

---

This server package is the core logic engine for the Halloween project, enabling real-time video inference and control of connected dolls.
