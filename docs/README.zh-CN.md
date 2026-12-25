# Jessibuca Mosaic Plugin Demo（马赛克插件演示）

[English](../README.md) | [中文](./README.zh-CN.md)

## 文档目录

- [INTEGRATION.zh-CN.md](./INTEGRATION.zh-CN.md) - Jessibuca 马赛克插件前端集成指南（中文）
- [INTEGRATION.md](./INTEGRATION.md) - Jessibuca Mosaic Plugin Frontend Integration Guide（英文原版）
- [Jessibuca Mosaic Plugin Frontend Integration Guide.md](./Jessibuca%20Mosaic%20Plugin%20Frontend%20Integration%20Guide.md) - Jessibuca 马赛克插件前端集成指南（英文副本）
- [H265_1080P_FIRST_FRAME_COMPATIBILITY.zh-CN.md](./H265_1080P_FIRST_FRAME_COMPATIBILITY.zh-CN.md) - 关于 H265 1080P 直播首帧灰屏问题兼容方案

---

## 核心特性

- **交互式马赛克网格编辑器**：提供 64×36 网格映射工具，支持通过画笔（`Brush`）绘制或橡皮擦（`Eraser`）清除 IoT 设备视频流中的隐私遮挡区域。
- **二进制聚合配置**：将可视化的网格区域压缩编码为紧凑的字节数组，适配多通道 IoT 设备的高效存储与下发。

---

## 使用指南

1. **配置参数**：在底部面板填写 **Server URL**、**Access Token**、**Device ID**、**Channel ID**、**Stream Type**（码流类型）以及 **Loading Delay (ms)**（首帧隐藏延迟，默认 `1000ms`）。
2. **开始播放**：点击 **"Play Video"** 按钮，播放器将连接并拉取对应视频流。
3. **自动加载马赛克**：视频起播后，Demo 会自动从服务端拉取该设备当前通道的马赛克配置，并同步渲染到右侧网格编辑器和视频画面上。
4. **绘制与编辑**：使用 `Brush`、`Eraser`、`Fill All`、`Clear All` 工具调整马赛克遮挡区域。
5. **保存到服务端**：编辑完成后点击 **"Save Settings"**，前端会将当前通道的配置打包进多通道聚合二进制数据中并提交保存，不会影响其他通道的既有配置。

---

## 如何运行本页面

由于现代浏览器对 WebAssembly 的安全限制，**不能**直接双击以 `file://` 协议打开 `mosaic-demo.html`，必须通过本地 HTTP 服务运行。

### 方式一：VS Code Live Server

1. 在 VS Code 中安装 [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer) 扩展。
2. 右键 `mosaic-demo.html`，选择 **"Open with Live Server"**。

### 方式二：Python HTTP Server（macOS / Linux）

在当前目录打开终端并执行：

```bash
python3 -m http.server 8080
```

然后在浏览器访问 [`http://localhost:8080/mosaic-demo.html`](http://localhost:8080/mosaic-demo.html)。

---

## 开发环境跨域（CORS）问题处理

本地调试调用外部接口（例如 `https://sit1.mettax.cn`）时，如果遇到浏览器 CORS 跨域限制，可临时使用浏览器扩展解决：

- 在 Chrome 应用商店安装 [Allow CORS: Access-Control-Allow-Origin](https://chrome.google.com/webstore/detail/allow-cors:-access-control/lhobafahddgcelffkeicbaginigeejlf)。
- 调试 `mosaic-demo.html` 期间开启该扩展，它会自动为接口响应注入允许跨域的响应头。
  _（注意：调试结束后请及时关闭该扩展，以保障日常浏览安全。）_
