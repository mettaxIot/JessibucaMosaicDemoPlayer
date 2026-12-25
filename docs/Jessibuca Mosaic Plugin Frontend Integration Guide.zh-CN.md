# Jessibuca 马赛克插件前端集成指南

[English](./Jessibuca%20Mosaic%20Plugin%20Frontend%20Integration%20Guide.md) | [中文](./Jessibuca%20Mosaic%20Plugin%20Frontend%20Integration%20Guide.zh-CN.md)

> 本文档面向需要集成 `jessibuca-mosaic-plugin.js` 并直接调用平台接口获取/保存马赛克配置的**前端开发者**。**无需自行开发后端服务**，直接使用平台提供的接口即可。

---

## 1. 概述

### 1.1 插件功能
- 为 Jessibuca 播放器播放的视频流叠加可配置的**马赛克遮挡区域**。
- 提供可选的网格编辑器，支持用户通过鼠标拖拽绘制或擦除马赛克区域。
- 马赛克配置通过平台接口持久化存储；同一设备与通道在下次播放时会自动加载已保存的遮挡配置。

### 1.2 集成步骤概览
1. 在页面中引入 `jessibuca.js` 和 `jessibuca-mosaic-plugin.js`。
2. 初始化播放器并挂载马赛克插件。
3. 调用平台接口获取已有马赛克配置并应用到播放器。
4. （可选）集成网格编辑器，允许用户修改马赛克区域。
5. 调用保存接口将用户修改后的马赛克配置上传至平台。

### 1.3 技术原理（简述）
插件将视频画面划分为 **64 列 × 36 行** 的网格单元，每个单元用 1 个 bit 表示（`1` = 马赛克，`0` = 透明），所有 bit 组成一个 **288 字节**的二进制数组。对于多通道设备（多路摄像头），所有通道的数据会聚合为一个二进制块。无需关心底层渲染细节，只需遵循下文的数据格式规范即可。

---

## 2. 插件集成（必选）

### 2.1 引入脚本文件
```html
<!-- 先引入 Jessibuca 播放器核心库 -->
<script src="https://your-cdn.com/jessibuca.js"></script>
<!-- 再引入马赛克插件 -->
<script src="https://your-cdn.com/jessibuca-mosaic-plugin.js"></script>
```

### 2.2 初始化播放器与插件
```javascript
const player = new Jessibuca({
    container: document.getElementById('video-container'),
    videoBuffer: 0.2,
    // ... 其他 Jessibuca 配置项
});

// 必须调用该方法以挂载马赛克插件
if (window.initJessibucaMosaic) {
    window.initJessibucaMosaic(player);
}
```

### 2.3 播放视频并应用马赛克
```javascript
player.play('ws://your-stream-url');   // 替换为实际流地址

player.on('start', () => {
    // 假设已获取当前通道对应的 288 字节数组
    const mosaicBytes = ...; // Uint8Array(288)
    if (mosaicBytes) {
        player.setMosaic(mosaicBytes);
    }
});
```

### 2.4 清除马赛克
```javascript
player.setMosaic(null);
```

---

## 3. 平台接口说明（前端直接调用）

平台提供以下两个接口，前端可直接调用，无需后端代理。

### 3.1 获取设备马赛克配置

**接口地址**：
```
POST /v2/openapi/device/expand/info
```

**请求头**：
```
Content-Type: application/json
Authorization: <your-token>
```

**请求体**：
```json
{
    "deviceId": "Device ID"   // 字符串，例如 "DEV123456"
}
```

**成功响应**：
```json
{
    "code": 0,
    "msg": "success",
    "data": {
        "channelMosaic": "AgEAAAAAAAAA...AwP//////////"   // Base64 字符串
    }
}
```

**字段说明**：
- `code`：`0` 表示成功，非 `0` 表示失败。
- `data.channelMosaic`：**Base64 编码的多通道聚合二进制数据**。若设备尚无马赛克配置，该字段可能为空字符串或 `null`。

### 3.2 保存设备马赛克配置

**接口地址**：
```
POST /v2/openapi/device/expand/save/channel/mosaic
```

**请求头**：
```
Content-Type: application/json
Authorization: <your-token>
```

**请求体**：
```json
{
    "deviceId": "Device ID",
    "channelMosaic": [2, 1, 0, 0, ..., 3, 255, 255, ...]   // 数值数组
}
```

**说明**：
- `channelMosaic` 必须是**数值数组**（每个元素范围为 `0~255`）。数组长度为 `1 + N * (1 + 288)`，其中 `N` 为本次保存的通道数量。
- 需要将多通道马赛克数据按第 4 节的聚合格式打包，并转换为普通 JSON 数组。

**成功响应**：
```json
{
    "code": 0,
    "msg": "success"
}
```

---

## 4. 马赛克数据格式（核心）

### 4.1 单通道格式（288 字节）
- 网格划分：64 列 × 36 行 = 2304 个单元格。
- 每个单元格占 1 bit：`1` 表示打码，`0` 表示透明。
- 存储方式：共 288 字节，**高位在前**（MSB first）。

**辅助函数（可直接复制到项目中使用）**：
```javascript
// 坐标列表转 288 字节数组
function mosaicDataToBytes(data) { ... }

// 288 字节数组转坐标列表
function bytesToMosaicData(bytes) { ... }
```

### 4.2 多通道聚合格式（用于接口传输）
平台使用如下二进制格式将多个通道的配置合并存储：

```
Byte 0: 通道数量 N (0~32)
随后重复 N 次：
   Byte 1: channelId (1~32)
   Bytes 2~289: 该通道对应的 288 字节马赛克数据
```

**总长度** = `1 + N * 289` 字节。

- **获取接口**返回的聚合数据为 **Base64 字符串**。
- **保存接口**接收的聚合数据为 **数值数组**（普通 JSON 数组）。

---

## 5. 完整数据处理流程（含代码）

以下工具函数与接口调用逻辑可直接复制到项目中使用。

### 5.1 工具函数

```javascript
// ========== 常量 ==========
const GRID_COLS = 64;
const GRID_ROWS = 36;
const GRID_SIZE = 8;   // 每个单元格的逻辑像素尺寸，x/y 为 8 的倍数

/**
 * 坐标列表转 288 字节数组
 * @param {Array} data - [{x, y}]，其中 x, y 为 8 的倍数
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
 * 288 字节数组转坐标列表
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
 * 将获取接口返回的 Base64 聚合数据解析为 { channelId: Uint8Array } 对象
 * @param {string|null} base64Str - 接口返回的 channelMosaic 字段
 * @returns {Object} 例如 { 1: Uint8Array(288), 3: Uint8Array(288) }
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
 * 将多通道马赛克数据（坐标列表或字节数组）打包为保存接口所需的聚合数值数组
 * @param {Object} channelMap - { channelId: mosaicDataArray 或 Uint8Array }
 * @returns {Array} 数值数组 (0~255)，可直接作为请求体中的 channelMosaic
 */
function packToAggregatedArray(channelMap) {
    const entries = Object.entries(channelMap).filter(([_, data]) => {
        if (!data) return false;
        if (Array.isArray(data)) return true; // 保留空数组以支持清空该通道马赛克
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
    return Array.from(aggregated);   // 转为普通数组以便 JSON 序列化
}
```

### 5.2 获取马赛克配置并应用到播放器

```javascript
const API_BASE = "https://your-platform-api.com";   // 替换为实际平台域名
const TOKEN = "your-auth-token";
const DEVICE_ID = "DEV123456";
const CHANNEL_ID = 1;   // 当前正在播放的通道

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
            console.warn('获取马赛克配置失败:', res.msg);
            return;
        }
        const base64 = res.data?.channelMosaic;
        const parsed = parseAggregatedFromBase64(base64);
        if (parsed[channelId]) {
            const bytes = parsed[channelId];      // Uint8Array(288)
            // 若同时使用编辑器，可转换：const mosaicData = bytesToMosaicData(bytes);
            if (player && player.setMosaic) {
                player.setMosaic(bytes);
            }
        } else {
            // 该通道无配置时清除马赛克
            if (player && player.setMosaic) {
                player.setMosaic(null);
            }
        }
    } catch (err) {
        console.error('加载马赛克配置出错:', err);
    }
}

// 在播放器的 'start' 事件中调用
player.on('start', () => {
    loadAndApplyMosaic(player, CHANNEL_ID);
});
```

### 5.3 保存马赛克配置

用户通过编辑器修改马赛克区域后，调用以下函数保存：

```javascript
// 假设维护了如下多通道数据对象
let allChannelsData = {
    1: mosaicDataForChannel1,   // 坐标列表或 Uint8Array
    2: mosaicDataForChannel2,
    // ...
};

async function saveMosaicConfig() {
    const aggregatedArray = packToAggregatedArray(allChannelsData);
    if (aggregatedArray.length === 0) {
        console.warn('没有可保存的马赛克数据');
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
            alert('保存成功');
        } else {
            alert('保存失败: ' + res.msg);
        }
    } catch (err) {
        console.error('保存马赛克配置出错:', err);
    }
}
```

---

## 6. 可选网格编辑器集成

项目提供了完整的网格编辑器组件（源码见 `mosaic-demo.html`），可直接复用，支持用户可视化绘制/擦除马赛克区域，并通过 `player.setMosaic` 实时预览效果。

### 6.1 编辑器核心变量
```javascript
let mosaicData = [];            // 当前通道的坐标列表
let allChannelMosaicData = {};  // 所有通道的坐标列表数据
```

### 6.2 集成步骤
1. 从 Demo 中复制 `.mosaic-grid` 等 HTML 结构到你的页面中。
2. 复制 `initMosaicGrid`、`updateGridDisplay`、`startDrawing`、`stopDrawing` 等 JS 函数到你的代码中。
3. 页面加载时，使用 `parseAggregatedFromBase64` 获取已有配置，转换为坐标列表存入 `mosaicData` 并调用 `updateGridDisplay`。
4. 用户每次编辑后，调用 `applyMosaicToVideo()` 实时更新视频上的马赛克显示。
5. 保存时，使用 `packToAggregatedArray` 打包 `allChannelMosaicData` 并调用保存接口。

**关键函数**：
```javascript
function applyMosaicToVideo() {
    if (!player || !player.setMosaic) return;
    const bytes = mosaicDataToBytes(mosaicData);
    player.setMosaic(bytes);
}
```

---

## 7. 完整示例（HTML）

下面是一个集成播放器、马赛克加载与保存按钮的最小可用示例（为简洁起见省略了编辑器，完整编辑器代码请参考 Demo）。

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
        let allChannelsData = {}; // 保存所有通道数据，避免保存时覆盖其他通道配置

        // 初始化播放器
        player = new Jessibuca({ container: document.getElementById('container') });
        window.initJessibucaMosaic(player);

        // 替换为实际流地址
        player.play('ws://your-stream-url');

        // 将第 5.1 节的工具函数复制到此处
        // function mosaicDataToBytes, bytesToMosaicData, parseAggregatedFromBase64, packToAggregatedArray
        // ...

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
            // 示例：为当前通道保存全屏马赛克
            const fullBytes = new Uint8Array(288).fill(0xFF);
            
            // 合并进 allChannelsData，避免覆盖其他通道的配置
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

## 8. 常见问题

**Q1: 接口返回的 `channelMosaic` 是 Base64 字符串，如何获取某个通道的字节数组？**  
A: 使用 `parseAggregatedFromBase64(base64str)`，它会返回 `channelId -> Uint8Array` 的映射对象。

**Q2: 保存接口中的 `channelMosaic` 必须传数值数组吗？能否直接传 Base64？**  
A: 保存接口要求传入数值数组。请使用 `packToAggregatedArray()` 生成数组后直接放入请求体。

**Q3: 如何只保存某一个通道的马赛克而不影响其他通道？**  
A: 如果接口是设备级全量覆盖，需先通过获取接口拉取所有通道数据并维护在 Map 中，合并当前通道的新数据（例如 `allChannelsData[1] = newMosaicData;`）后，再将完整 Map 传给 `packToAggregatedArray()`。若后端接口支持局部增量更新，则只需传 `{ 1: mosaicData }`。

**Q4: 可以不集成编辑器，只做马赛克的加载和保存吗？**  
A: 可以。直接将接口获取到的字节数组传给 `player.setMosaic(bytes)` 即可显示马赛克；需要修改时，自行构造字节数组或坐标列表并调用保存接口即可。

**Q5: bit 顺序真的是高位在前（MSB first）吗？**  
A: 是的，文档中提供的所有辅助函数均严格遵循 MSB first，请勿修改位序逻辑。

**Q6: 接口返回错误码怎么办？**  
A: 请检查 Token 是否有效、`deviceId` 是否存在以及网络是否连通，具体错误信息可查看 `res.msg`。

---

## 9. 参考资料

- **插件文件**：`jessibuca-mosaic-plugin.js`
- **完整编辑器示例**：`mosaic-demo.html`
- **JessibucaMosaicDemoPlayer 文档仓库**：[https://github.com/mettaxIot/JessibucaMosaicDemoPlayer](https://github.com/mettaxIot/JessibucaMosaicDemoPlayer)

如需技术支持，请附带请求/响应日志联系平台技术团队。
