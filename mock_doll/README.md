# Mock Doll Simulator

This package provides a React-based web application that simulates the behavior of a Halloween project doll for fast development and testing.

## Project Overview

The mock doll app connects to the Halloween project server via websocket on a button click. It captures video feed from the attached camera and streams it to the server, mimicking the real doll's behavior.

## Features

- Connects to the server using websocket.
- Streams live video feed from the user's camera.
- Simulates the doll's video frame sending for inference.

## Usage

1. Install dependencies:

```bash
pnpm install
```

2. Run the development server:

```bash
pnpm run dev
```

3. Open the app in your browser (usually at `http://localhost:3000`).

4. Click the "Connect" button to start streaming video to the server.

## Architecture

- Built with React and TypeScript.
- Uses browser's MediaDevices API to access the camera.
- Manages websocket connection to the Halloween project server.

## Notes

- This is a simulation tool for development and testing only.
- It mimics the doll's video streaming behavior but does not implement all doll features.

---

This mock doll app accelerates development by providing a fast and easy way to test server interactions without needing the physical doll hardware.
