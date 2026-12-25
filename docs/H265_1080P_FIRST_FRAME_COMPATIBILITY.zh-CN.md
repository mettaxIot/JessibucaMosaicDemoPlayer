# 关于 H265 1080P 直播首帧灰屏问题兼容

[English](./H265_1080P_FIRST_FRAME_COMPATIBILITY.md) | [中文](./H265_1080P_FIRST_FRAME_COMPATIBILITY.zh-CN.md)

## 问题背景

在播放 **H265 1080P** 直播流（尤其是高码率主码流）时，部分设备在刚起播解码渲染的前几百毫秒内，画面可能短暂出现**灰屏或花屏**，随后恢复正常。

## 出现原因

1. **首帧缺少完整关键帧与参数集（VPS / SPS / PPS / IDR）**：直播流接入时，首批到达的数据不一定从携带完整参数集的 IDR 关键帧开始，或夹杂了依赖前序帧的 P / B 帧；解码器在缺少完整参考帧时解码，未参考区域会呈现默认灰度（灰屏）或错误像素块（花屏），直到下一个完整关键帧到达后恢复正常。
2. **1080P H265 高码率下，首帧分片与解码初始化耗时更长**：相比子码流或 H264，1080P H265 单帧数据量更大、编码结构更复杂；在网络抖动或设备出流较慢时，首帧尚未完全稳定，解码管线已开始输出首批画面，导致前几帧出现短暂异常。
3. **播放器 `start` 事件与画面稳定存在时间差**：播放器触发 `start`（默认撤销 Loading）仅表示解码器开始输出第一帧，并不代表画面已完整清晰；随后几百毫秒内后续完整帧覆盖上来即可恢复，因此可通过延长 Loading 展示掩盖这一阶段。

## 解决思路

通过**延长播放器 Loading 展示时间**，在首帧解码稳定前先隐藏视频画面并保持 Loading 遮罩，从而掩盖首帧灰屏/花屏阶段：

1. **隐藏画面并保持 Loading**：在容器上添加状态类（如 `is-hiding-first-frame`），将容器内的 `canvas` / `video` 设为 `opacity: 0 !important`，同时强制 `.jessibuca-loading` 保持 `display: flex !important`。
2. **起播后延迟撤除遮罩**：在点击播放时开启隐藏状态；当播放器触发 `start` 事件后，不立即显示画面，而是延迟指定毫秒数（如 `1000ms`）后再移除 `is-hiding-first-frame` 类。
3. **异常与状态兜底**：在 `error`、`timeout`、`loadingTimeout`、`pause` 以及销毁/重建播放器时，立即清理定时器并重置隐藏状态，防止 Loading 遮罩一直卡住。

## 实现参考（与 `mosaic-demo.html` 一致）

### 1. CSS 样式

```css
#container {
    position: relative;
}

#container.is-hiding-first-frame canvas,
#container.is-hiding-first-frame video {
    opacity: 0 !important;
}

#container.is-hiding-first-frame .jessibuca-loading {
    display: flex !important;
}
```

### 2. JS 延迟控制

```javascript
let hidingFirstFrame = false;
let firstFrameTimer = null;

function clearFirstFrameTimer() {
    if (firstFrameTimer) {
        clearTimeout(firstFrameTimer);
        firstFrameTimer = null;
    }
}

function setHidingFirstFrame(hiding) {
    hidingFirstFrame = hiding;
    $container.classList.toggle('is-hiding-first-frame', hiding);
}

function scheduleRevealAfterFirstFrame(delayMs = 1000) {
    clearFirstFrameTimer();
    if (delayMs <= 0) {
        setHidingFirstFrame(false);
        return;
    }
    firstFrameTimer = setTimeout(() => {
        firstFrameTimer = null;
        setHidingFirstFrame(false);
    }, delayMs);
}
```

在播放与播放器事件中接入：

```javascript
// 发起播放前
clearFirstFrameTimer();
setHidingFirstFrame(delayMs > 0);
jessibuca.play(playUrl);

// 首帧渲染完成时延迟关闭 Loading
jessibuca.on('start', function () {
    if (hidingFirstFrame) {
        scheduleRevealAfterFirstFrame(delayMs);
    }
});

// 异常、超时或暂停时立即恢复，避免 Loading 卡死
['error', 'timeout', 'loadingTimeout', 'pause'].forEach((evt) => {
    jessibuca.on(evt, function () {
        clearFirstFrameTimer();
        setHidingFirstFrame(false);
    });
});
```

## 延长时间设置建议

`mosaic-demo.html` 中默认延迟为 **`1000ms`**（下拉选项提供 `0` / `300` / `500` / `1000` / `1500` ms）。

**具体延长时间需要结合实际网络情况和设备出流速度自行衡量，没有固定值：**

- **网络良好、起播较快**：建议 `300ms ~ 500ms`，既能盖住短暂灰屏，又不会明显拖慢起播体感。
- **弱网环境或高码率 1080P H265 首帧稳定较慢**：可适当调大至 `1000ms ~ 1500ms`。
- **延迟过大时的权衡**：延迟越长，首帧灰屏越不容易露出，但用户看到 Loading 的等待时间也会相应变长，建议结合实际测试效果折中取值。
