# Halloween Project Dashboard

This package provides a React-based dashboard application that connects to the Halloween project server on the `/viewer` websocket namespace.

## Project Overview

The dashboard displays real-time information from all connected dolls in a grid layout. It shows the video feeds from each doll's camera, the pan and tilt control instructions sent from the server, and any detected bounding boxes from the inference results.

## Features

- Connects to the server's `/viewer` websocket namespace.
- Receives and displays live video frames from multiple dolls.
- Shows pan and tilt control commands for each doll.
- Displays bounding boxes around detected people in the video feed.
- Organizes doll feeds in a responsive grid layout for easy monitoring.

## Usage

1. Install dependencies:

```bash
pnpm install
```

2. Run the development server:

```bash
pnpm run dev
```

3. Open the dashboard in your browser (usually at `http://localhost:3000`).

4. View real-time video feeds and control data from connected dolls.

## Architecture

- Built with React and TypeScript.
- Uses websocket connection to the Halloween project server `/viewer` namespace.
- Manages state for multiple doll video streams and control data.
- Renders a grid of video components with overlayed control and bounding box information.

## Notes

- This dashboard is intended for monitoring and debugging the Halloween project dolls.
- It provides a comprehensive view of what each doll "sees" and the control instructions it receives.

---

This dashboard package is a key tool for visualizing and interacting with the Halloween project dolls in real-time.
