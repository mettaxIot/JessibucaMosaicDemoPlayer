<!--
 * @Author: “xululu”
 * @Date: 2026-04-10 17:48:31
 * @LastEditTime: 2026-04-29 15:14:55
 * @LastEditors: “xululu” ”xdzhxyzijk@163.com“
 * @Description:
-->

# Jessibuca Mosaic Plugin Demo

[English](./README.md) | [中文](./docs/README.zh-CN.md)

## Documentation

### Integration Guides

- [Jessibuca Mosaic Plugin Frontend Integration Guide.md](./docs/Jessibuca%20Mosaic%20Plugin%20Frontend%20Integration%20Guide.md) - Jessibuca Mosaic Plugin Frontend Integration Guide (API usage, data format & code examples)

### Extensions & Compatibility

- [FIRST_FRAME_GRAY_ARTIFACT_COMPATIBILITY.md](./docs/FIRST_FRAME_GRAY_ARTIFACT_COMPATIBILITY.md) - Compatibility Solution for First-Frame Gray / Corrupted Screen (Live Stream)

---

## Key Features

- **Interactive Editor Grid**: Provides a robust 64x36 grid-mapping tool, allowing users to draw (`Brush`) or remove (`Eraser`) censoring fields specifically modeled for IoT device parameters.
- **Binary Configurations**: Translates visual pixel patterns into deeply compressed aggregate Byte arrays tailored precisely for multiplex IoT channels.

---

## Usage Guide

1. **Configure Parameters**: In the bottom panel, enter the target **Server URL**, your authorization **Access Token**, **Device ID**, **Channel ID**, **Stream Type**, and **Loading Delay (ms)** (first-frame hiding delay, default `1000ms`).
2. **Start Playback**: Click the **"Play Video"** button. The player will establish a connection to the provided video stream interface.
3. **Auto-Fetch Mosaics**: Once the video stream successfully starts, the demo will automatically fetch the latest mosaic configuration from the server and accurately reflect the bounds both onto the visual editor grid and over the live video player.
4. **Draw and Edit**: Select the `Brush`, `Eraser`, `Fill All`, or `Clear All` tools to construct your targeted block mapping. You can draw directly on the grid to add privacy censoring.
5. **Save to Server**: After finalizing your modifications, click the **"Save Settings"** button. The frontend will dynamically package your new fields into the multiplex aggregate binary stream without harming configurations from other disjoint channels, and successfully dispatch it to the backend endpoint.

---

## How to Run This HTML File

Due to modern browser security restrictions regarding WebAssembly, you **cannot** run this demo by simply double-clicking the file (`file://` protocol). You must serve it via a local HTTP web server.

### Option 1: VS Code Live Server

1. Install the [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer) extension in Visual Studio Code.
2. Right-click on `mosaic-demo.html` and select **"Open with Live Server"**.

### Option 2: Python HTTP Server (MacOS / Linux)

Open a terminal in this directory and run:

```bash
python3 -m http.server 8080
```

Then visit [`http://localhost:8080/mosaic-demo.html`](http://localhost:8080/mosaic-demo.html) in your browser.

---

## Solving Cross-Domain (CORS) Issues in Development

If you encounter CORS (Cross-Origin Resource Sharing) issues during local development when the application tries to communicate with external APIs (e.g. `https://sit1.mettax.cn`), you can quickly bypass it using a browser extension.

### Utilizing a Browser Extension

You can install a CORS-altering extension from the Chrome Web Store such as [Allow CORS: Access-Control-Allow-Origin](https://chrome.google.com/webstore/detail/allow-cors:-access-control/lhobafahddgcelffkeicbaginigeejlf).

- Click the extension to toggle it **ON** during the period you debug `mosaic-demo.html`.
- It will natively intercept request queries and inject proper origin/allow headers into the API's server responses.
  _(Warning: Make sure to toggle this OFF once you finish working for standard online security)._
