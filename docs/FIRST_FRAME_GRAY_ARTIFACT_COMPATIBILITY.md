# Compatibility Solution for First-Frame Gray / Corrupted Screen

[English](./FIRST_FRAME_GRAY_ARTIFACT_COMPATIBILITY.md) | [中文](./FIRST_FRAME_GRAY_ARTIFACT_COMPATIBILITY.zh-CN.md)

## Background

When playing high-resolution live streams (especially high-bitrate main streams), some devices may occasionally experience a brief **gray or corrupted (artifacted) frame** during the first few hundred milliseconds of decoding and rendering before returning to normal.

## Root Causes

1. **Missing Complete Keyframe & Parameter Sets (`VPS / SPS / PPS / IDR`)**: When joining a live stream, the initial packets received may not start on a clean IDR keyframe carrying complete parameter sets, or may contain P/B frames that depend on prior frames. Decoding without a complete reference frame causes unreferenced macroblocks to render as default gray (gray screen) or corrupted blocks until the next full IDR frame arrives.
2. **Longer Fragmentation & Decoder Initialization for 1080P H.265**: Compared with sub-streams or H.264, 1080P H.265 frames have larger payloads and more complex coding structures (e.g., multiple slices and reference frames). Under slight network jitter or slower device output, the decoder pipeline may begin outputting initial frames before the first frame is fully stabilized.
3. **Timing Gap Between `start` Event and Visual Stability**: The player's `start` event (which hides the default Loading overlay) only indicates that the decoder has started outputting the first frame—not that the frame is clean and complete. Subsequent complete frames usually overwrite it within a few hundred milliseconds, so extending the Loading overlay hides this transient artifact window.

## Solution

Extend the player's **Loading overlay** to keep the video surface hidden until initial decoding stabilizes:

1. **Hide Video & Keep Loading Visible**: Add a state class (e.g., `is-hiding-first-frame`) to the player container, setting `canvas` / `video` to `opacity: 0 !important` while forcing `.jessibuca-loading` to remain `display: flex !important`.
2. **Delay Reveal After `start`**: Enable the hiding state when playback starts; once `start` fires, wait for the configured delay (e.g., `1000ms`) via `setTimeout` before removing `is-hiding-first-frame`.
3. **Error & State Safeguards**: Clear the timer and reset the hiding state on `error`, `timeout`, `loadingTimeout`, `pause`, or player destroy/re-init so the Loading overlay never gets stuck.

## Reference Implementation (Consistent with `mosaic-demo.html`)

### 1. CSS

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

### 2. JS Delay Control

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

Hook into playback and player events:

```javascript
// Before starting playback
clearFirstFrameTimer();
setHidingFirstFrame(delayMs > 0);
jessibuca.play(playUrl);

// Delay hiding the Loading overlay after first frame starts
jessibuca.on('start', function () {
    if (hidingFirstFrame) {
        scheduleRevealAfterFirstFrame(delayMs);
    }
});

// Reset immediately on error, timeout, or pause
['error', 'timeout', 'loadingTimeout', 'pause'].forEach((evt) => {
    jessibuca.on(evt, function () {
        clearFirstFrameTimer();
        setHidingFirstFrame(false);
    });
});
```

## Delay Duration Guidelines

In `mosaic-demo.html`, the default delay is **`1000ms`** (dropdown options: `0`, `300`, `500`, `1000`, `1500` ms).

**There is no fixed optimal value—choose the delay based on your actual network conditions and device stream startup speed:**

- **Good network & fast startup**: `300ms ~ 500ms` is recommended to mask brief gray frames without noticeably slowing perceived startup.
- **Weak network or slow 1080P H.265 keyframe stabilization**: Increase to `1000ms ~ 1500ms`.
- **Trade-off**: Longer delays reduce the chance of exposing first-frame artifacts, at the cost of a longer Loading wait. Tune based on real-world testing.
