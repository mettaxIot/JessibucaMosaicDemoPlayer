# Jessibuca Mosaic Plugin Frontend Integration Guide

[English](./Jessibuca%20Mosaic%20Plugin%20Frontend%20Integration%20Guide.md) | [中文](./Jessibuca%20Mosaic%20Plugin%20Frontend%20Integration%20Guide.zh-CN.md)

> This document is for **frontend developers** integrating our `jessibuca-mosaic-plugin.js` and directly calling our platform APIs to fetch and save mosaic configurations. **You do not need to develop your own backend** – just use our provided endpoints.

---

## 1. Overview

### 1.1 Plugin Functionality
- Adds configurable **mosaic blur regions** to video streams played with Jessibuca player.
- Provides an optional grid-based editor allowing users to draw/erase mosaic areas via mouse drag.
- Mosaic configurations are stored on our platform via provided APIs; the same device/channel will automatically load saved settings on next playback.

### 1.2 What You Need to Do
1. Include `jessibuca.js` and `jessibuca-mosaic-plugin.js` in your page.
2. Initialize the player and mount the mosaic plugin.
3. Call our API to fetch existing mosaic config and apply it to the player.
4. (Optional) Integrate the grid editor to let users modify mosaic regions.
5. Call our save API to upload user-modified mosaic config to the platform.

### 1.3 Technical Principle (Brief)
The plugin divides the video canvas into **64 columns × 36 rows** of grid cells. Each cell is represented by a single bit (1 = mosaic, 0 = transparent). All bits form a **288-byte** binary array. For multi‑channel devices (multiple cameras), data for all channels is aggregated into one binary block. You don’t need to understand the rendering details – just follow the data format specifications.

---

## 2. Plugin Integration (Mandatory)

### 2.1 Include Files
```html
<!-- First include Jessibuca player core -->
<script src="https://your-cdn.com/jessibuca.js"></script>
<!-- Then include the mosaic plugin -->
<script src="https://your-cdn.com/jessibuca-mosaic-plugin.js"></script>
```

### 2.2 Initialize Player and Plugin
```javascript
const player = new Jessibuca({
    container: document.getElementById('video-container'),
    videoBuffer: 0.2,
    // ... other Jessibuca options
});

// Must call this to attach the mosaic plugin
if (window.initJessibucaMosaic) {
    window.initJessibucaMosaic(player);
}
```

### 2.3 Play Video and Apply Mosaic
```javascript
player.play('ws://your-stream-url');   // your stream URL

player.on('start', () => {
    // Assume you've obtained the 288‑byte array for current channel
    const mosaicBytes = ...; // Uint8Array(288)
    if (mosaicBytes) {
        player.setMosaic(mosaicBytes);
    }
});
```

### 2.4 Clear Mosaic
```javascript
player.setMosaic(null);
```

---

## 3. Platform API Reference (Called Directly from Frontend)

We provide two APIs that you can call directly – no backend proxy needed.

### 3.1 Get Device Mosaic Configuration

**Endpoint**:
```
POST /v2/openapi/device/expand/info
```

**Headers**:
```
Content-Type: application/json
Authorization: <your-token>
```

**Request Body**:
```json
{
    "deviceId": "Device ID"   // string, e.g. "DEV123456"
}
```

**Success Response**:
```json
{
    "code": 0,
    "msg": "success",
    "data": {
        "channelMosaic": "AgEAAAAAAAAA...AwP//////////"   // Base64 string
    }
}
```

**Fields**:
- `code`: 0 = success, non‑zero indicates failure.
- `data.channelMosaic`: **Base64-encoded aggregated binary data**. If no mosaic config exists for the device, this field may be an empty string or `null`.

### 3.2 Save Device Mosaic Configuration

**Endpoint**:
```
POST /v2/openapi/device/expand/save/channel/mosaic
```

**Headers**:
```
Content-Type: application/json
Authorization: <your-token>
```

**Request Body**:
```json
{
    "deviceId": "Device ID",
    "channelMosaic": [2, 1, 0, 0, ..., 3, 255, 255, ...]   // number array
}
```

**Description**:
- `channelMosaic` must be a **number array** (each value 0~255). The array length equals `1 + N * (1 + 288)` where N is the number of channels you are saving.
- You need to pack multi‑channel mosaic data into the aggregated format (see Section 4) and convert to a plain array.

**Success Response**:
```json
{
    "code": 0,
    "msg": "success"
}
```

---

## 4. Mosaic Data Format (Core)

### 4.1 Single Channel Format (288 bytes)
- Grid: 64 columns × 36 rows → 2304 cells.
- Each cell = 1 bit: `1` = mosaic, `0` = transparent.
- Storage: 288 bytes, **most‑significant bit first** (MSB first).

**Helper functions (provided – copy into your project)**:
```javascript
// Convert coordinate list to 288‑byte array
function mosaicDataToBytes(data) { ... }

// Convert 288‑byte array to coordinate list
function bytesToMosaicData(bytes) { ... }
```

### 4.2 Multi‑Channel Aggregated Format (Used for API Transfer)
Our platform uses the following binary format to store configurations of multiple channels in one blob:

```
Byte 0: Number of channels N (0~32)
Then repeated N times:
   Byte 1: channelId (1~32)
   Bytes 2~289: 288 bytes of mosaic data for that channel
```

**Total length** = `1 + N * 289` bytes.

- The **Get API** returns this aggregated format as a **Base64 string**.
- The **Save API** expects this aggregated format as a **number array** (plain JSON array).

---

## 5. Complete Data Processing Flow (with Code)

All utility functions and API call logic are provided below – copy them into your project.

### 5.1 Utility Functions

```javascript
// ========== Constants ==========
const GRID_COLS = 64;
const GRID_ROWS = 36;
const GRID_SIZE = 8;   // logical pixel size per cell, x/y are multiples of 8

/**
 * Convert coordinate list to 288‑byte array
 * @param {Array} data - [{x, y}] where x,y are multiples of 8
 * @returns {Uint8Array}
 */
function mosaicDataToBytes(data) {
    const bytes = new Uint8Array(288);
    data.forEach(item => {
        const col = Math.round(item.x / GRID_SIZE);
        const row = Math.round(item.y / GRID_SIZE);
        const cellIndex = row * GRID_COLS + col;
        if (cellIndex < GRID_COLS * GRID_ROWS) {
            const byteIndex = Math.floor(cellIndex / 8);
            const bitShift = 7 - (cellIndex % 8);
            bytes[byteIndex] |= (1 << bitShift);
        }
    });
    return bytes;
}

/**
 * Convert 288‑byte array to coordinate list
 * @param {Uint8Array} bytes
 * @returns {Array}
 */
function bytesToMosaicData(bytes) {
    const result = [];
    for (let i = 0; i < bytes.length; i++) {
        const byte = bytes[i];
        if (byte === 0) continue;
        for (let bit = 0; bit < 8; bit++) {
            if ((byte >> (7 - bit)) & 1) {
                const cellIndex = i * 8 + bit;
                const row = Math.floor(cellIndex / GRID_COLS);
                const col = cellIndex % GRID_COLS;
                result.push({ x: col * GRID_SIZE, y: row * GRID_SIZE });
            }
        }
    }
    return result;
}

/**
 * Parse Base64 aggregated data returned by Get API into object { channelId: Uint8Array }
 * @param {string|null} base64Str - channelMosaic field from API response
 * @returns {Object} e.g. { 1: Uint8Array(288), 3: Uint8Array(288) }
 */
function parseAggregatedFromBase64(base64Str) {
    if (!base64Str) return {};
    const binary = atob(base64Str);
    const aggregated = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        aggregated[i] = binary.charCodeAt(i);
    }
    const count = aggregated[0];
    let offset = 1;
    const result = {};
    for (let i = 0; i < count; i++) {
        const channelId = aggregated[offset];
        const channelBytes = aggregated.slice(offset + 1, offset + 1 + 288);
        result[channelId] = channelBytes;
        offset += 1 + 288;
    }
    return result;
}

/**
 * Pack multi‑channel mosaic data (coordinate lists or byte arrays) into aggregated number array for Save API
 * @param {Object} channelMap - { channelId: mosaicDataArray OR Uint8Array }
 * @returns {Array} number array (0~255) ready to be used as channelMosaic in request body
 */
function packToAggregatedArray(channelMap) {
    const entries = Object.entries(channelMap).filter(([_, data]) => {
        if (!data) return false;
        if (Array.isArray(data)) return true; // Keep empty array to clear mosaic
        if (data instanceof Uint8Array) return true;
        return false;
    });
    const N = entries.length;
    const totalLen = 1 + N * (1 + 288);
    const aggregated = new Uint8Array(totalLen);
    aggregated[0] = N;
    let offset = 1;
    for (const [ch, data] of entries) {
        const channelId = parseInt(ch);
        aggregated[offset] = channelId;
        let bytes;
        if (Array.isArray(data)) {
            bytes = mosaicDataToBytes(data);
        } else if (data instanceof Uint8Array) {
            bytes = data;
        } else {
            continue;
        }
        aggregated.set(bytes, offset + 1);
        offset += 1 + 288;
    }
    return Array.from(aggregated);   // convert to plain array for JSON serialization
}
```

### 5.2 Fetch Mosaic Config and Apply to Player

```javascript
const API_BASE = "https://your-platform-api.com";   // replace with actual platform URL
const TOKEN = "your-auth-token";
const DEVICE_ID = "DEV123456";
const CHANNEL_ID = 1;   // current channel being played

async function loadAndApplyMosaic(player, channelId) {
    try {
        const response = await fetch(`${API_BASE}/v2/openapi/device/expand/info`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': TOKEN
            },
            body: JSON.stringify({ deviceId: DEVICE_ID })
        });
        const res = await response.json();
        if (res.code !== 0) {
            console.warn('Failed to fetch mosaic config:', res.msg);
            return;
        }
        const base64 = res.data?.channelMosaic;
        const parsed = parseAggregatedFromBase64(base64);
        if (parsed[channelId]) {
            const bytes = parsed[channelId];      // Uint8Array(288)
            // If you also use the editor, you can convert: const mosaicData = bytesToMosaicData(bytes);
            if (player && player.setMosaic) {
                player.setMosaic(bytes);
            }
        } else {
            // No configuration for this channel – clear mosaic
            if (player && player.setMosaic) {
                player.setMosaic(null);
            }
        }
    } catch (err) {
        console.error('Error loading mosaic config:', err);
    }
}

// Call inside player's 'start' event
player.on('start', () => {
    loadAndApplyMosaic(player, CHANNEL_ID);
});
```

### 5.3 Save Mosaic Configuration

After the user modifies mosaic regions via the editor, call this function:

```javascript
// Assume you maintain a variable like this
let allChannelsData = {
    1: mosaicDataForChannel1,   // either coordinate list or Uint8Array
    2: mosaicDataForChannel2,
    // ...
};

async function saveMosaicConfig() {
    const aggregatedArray = packToAggregatedArray(allChannelsData);
    if (aggregatedArray.length === 0) {
        console.warn('No mosaic data to save');
        return;
    }
    try {
        const response = await fetch(`${API_BASE}/v2/openapi/device/expand/save/channel/mosaic`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': TOKEN
            },
            body: JSON.stringify({
                deviceId: DEVICE_ID,
                channelMosaic: aggregatedArray
            })
        });
        const res = await response.json();
        if (res.code === 0) {
            alert('Save successful');
        } else {
            alert('Save failed: ' + res.msg);
        }
    } catch (err) {
        console.error('Error saving mosaic config:', err);
    }
}
```

---

## 6. Optional Grid Editor Integration

We provide a full grid editor component (source code in `mosaic-demo.html`). You can reuse it directly to allow users to draw/erase mosaic regions visually, with real‑time preview via `player.setMosaic`.

### 6.1 Editor Core Variables
```javascript
let mosaicData = [];            // coordinate list for current channel
let allChannelMosaicData = {};  // all channels' data in coordinate list form
```

### 6.2 Integration Steps
1. Copy the HTML structure (`.mosaic-grid`, etc.) from the demo into your page.
2. Copy the JavaScript functions `initMosaicGrid`, `updateGridDisplay`, `startDrawing`, `stopDrawing`, etc. into your codebase.
3. On page load, fetch existing config using `parseAggregatedFromBase64`, convert to coordinate list, store in `mosaicData`, and call `updateGridDisplay`.
4. Each time the user edits, call `applyMosaicToVideo()` to update the actual video mosaic in real time.
5. When saving, pack `allChannelMosaicData` using `packToAggregatedArray` and call the save API.

**Key function**:
```javascript
function applyMosaicToVideo() {
    if (!player || !player.setMosaic) return;
    const bytes = mosaicDataToBytes(mosaicData);
    player.setMosaic(bytes);
}
```

---

## 7. Complete Example (HTML)

Below is a minimal working example integrating player, mosaic loading, and a save button (editor omitted for brevity; refer to the demo for full editor code).

```html
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Mosaic Plugin Demo</title>
    <script src="https://your-cdn.com/jessibuca.js"></script>
    <script src="https://your-cdn.com/jessibuca-mosaic-plugin.js"></script>
    <style>
        #container { width: 800px; height: 450px; background: #000; }
        .controls { margin-top: 10px; }
    </style>
</head>
<body>
    <div id="container"></div>
    <div class="controls">
        <button id="saveBtn">Save Mosaic Config</button>
        <span id="status"></span>
    </div>

    <script>
        const API_BASE = "https://your-platform-api.com";
        const TOKEN = "your-token";
        const DEVICE_ID = "DEV123";
        const CHANNEL_ID = 1;

        let player;
        let currentMosaicBytes = null;
        let allChannelsData = {}; // Store all channels data to avoid overwrite on save

        // Initialize player
        player = new Jessibuca({ container: document.getElementById('container') });
        window.initJessibucaMosaic(player);

        // Replace with your actual stream URL
        player.play('ws://your-stream-url');

        // Copy the utility functions from section 5.1 here
        // function mosaicDataToBytes, bytesToMosaicData, parseAggregatedFromBase64, packToAggregatedArray
        // ... (paste them here)

        async function loadMosaic() {
            try {
                const resp = await fetch(`${API_BASE}/v2/openapi/device/expand/info`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': TOKEN },
                    body: JSON.stringify({ deviceId: DEVICE_ID })
                });
                const res = await resp.json();
                if (res.code === 0) {
                    allChannelsData = parseAggregatedFromBase64(res.data?.channelMosaic);
                    if (allChannelsData[CHANNEL_ID]) {
                        currentMosaicBytes = allChannelsData[CHANNEL_ID];
                        if (player && player.setMosaic) {
                            player.setMosaic(currentMosaicBytes);
                        }
                        document.getElementById('status').innerText = 'Mosaic loaded';
                    } else {
                        if (player && player.setMosaic) {
                            player.setMosaic(null);
                        }
                        document.getElementById('status').innerText = 'No mosaic config';
                    }
                }
            } catch (err) {
                console.error(err);
                document.getElementById('status').innerText = 'Load failed';
            }
        }

        async function saveFullMosaic() {
            // Example: save full‑screen mosaic for current channel
            const fullBytes = new Uint8Array(288).fill(0xFF);
            
            // Merge into allChannelsData so we don't wipe out other channels' config
            allChannelsData[CHANNEL_ID] = fullBytes;
            const aggregatedArray = packToAggregatedArray(allChannelsData);
            
            const resp = await fetch(`${API_BASE}/v2/openapi/device/expand/save/channel/mosaic`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': TOKEN },
                body: JSON.stringify({ deviceId: DEVICE_ID, channelMosaic: aggregatedArray })
            });
            const res = await resp.json();
            if (res.code === 0) {
                alert('Save successful');
                currentMosaicBytes = fullBytes;
                player.setMosaic(fullBytes);
            } else {
                alert('Save failed: ' + res.msg);
            }
        }

        player.on('start', () => {
            loadMosaic();
        });

        document.getElementById('saveBtn').onclick = saveFullMosaic;
    </script>
</body>
</html>
```

---

## 8. Frequently Asked Questions

**Q1: The API returns `channelMosaic` as a Base64 string. How do I get the byte array for my channel?**  
A: Use `parseAggregatedFromBase64(base64str)` – it returns an object mapping channelId → Uint8Array.

**Q2: For the Save API, does `channelMosaic` have to be a number array? Can I send Base64?**  
A: Our Save API expects a number array. Use `packToAggregatedArray()` to produce the array and put it directly in the request body.

**Q3: How do I save mosaic for only one channel without affecting others?**  
A: If the API uses device-level overwrite, you must maintain a map of all channels' data. Call the Get API first, merge your new channel data into the map (e.g. `allChannelsData[1] = newMosaicData;`), and then pass the entire map to `packToAggregatedArray()`. If the backend API supports partial upsert, sending just `{ 1: mosaicData }` is sufficient.

**Q4: Can I skip the editor and only use loading/saving?**  
A: Yes. Just call `player.setMosaic(bytes)` with bytes fetched from the API to display mosaic. To modify, construct your own byte array or coordinate list and call the save API.

**Q5: Is the bit order really MSB first?**  
A: Yes, all provided helper functions comply with MSB first. Do not change them.

**Q6: What if the API returns an error code?**  
A: Check your token validity, deviceId existence, and network. Error details are in `res.msg`.

---

## 9. References

- **Plugin file**: `jessibuca-mosaic-plugin.js`
- **Full editor example**: `mosaic-demo.html` (request from support)
- **JessibucaMosaicDemoPlayer documentation**: [https://github.com/mettaxIot/JessibucaMosaicDemoPlayer](https://github.com/mettaxIot/JessibucaMosaicDemoPlayer)

For technical support, please contact our platform team with request/response logs.