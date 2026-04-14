/**
 * Jessibuca Mosaic Plugin
 * 方便库版本更新时移植。
 * 使用方法：
 * 1. 在 Jessibuca.js 构造函数末尾添加：
 *    window.initJessibucaMosaic && window.initJessibucaMosaic(this);
 * 2. 在 Jessibuca.js 的 screenshot 方法中（绘制完视频帧后）添加：
 *    this._applyMosaicToCanvas && this._applyMosaicToCanvas(canvas); 或
 *    this.player._applyMosaicToCanvas && this.player._applyMosaicToCanvas(canvas);
 */
(function (window) {
    console.log('[JessibucaMosaicPlugin] Plugin loaded.');

    window.initJessibucaMosaic = function (player) {
        // 检查player是否有效
        if (!player || player._mosaicInitialized || player.destroyed) return;
        player._mosaicInitialized = true;
        console.log('[JessibucaMosaicPlugin] Initializing for player:', player);

        const mosaicState = {
            data: null,
            path: null,
            offscreen: null,
            canvas: document.createElement('canvas'),
            ctx: null
        };

        // 1. 初始化画布层
        const canvas = mosaicState.canvas;
        canvas.className = 'jessibuca-mosaic-layer';
        Object.assign(canvas.style, {
            position: 'absolute',
            top: '0',
            left: '0',
            width: '100%',
            height: 'calc(100% - 38px)',
            pointerEvents: 'none'
        });

        const ensureContainer = () => {
            if (player.$container && !canvas.parentNode) {
                // 找到底层的 video 元素，将马赛克画布插在它和 UI 控件之间
                const videoEl = player.$videoElement || (player.video && player.video.$videoElement) || player.$video;
                if (videoEl && videoEl.nextSibling) {
                    player.$container.insertBefore(canvas, videoEl.nextSibling);
                } else {
                    player.$container.appendChild(canvas);
                }
                mosaicState.ctx = canvas.getContext('2d');
            }
        };

        // 2. 核心渲染算法
        const render = function (ctx, w, h, data) {
            if (!data || w <= 0 || h <= 0) return;

            ctx.save();
            const cellW = w / 64;
            const cellH = h / 36;

            // 路径优化：如果当前维度与缓存不符，则使用本地路径（针对截图）
            let path = mosaicState.path;
            if (!path || mosaicState.cachedW !== w || mosaicState.cachedH !== h) {
                path = new Path2D();
                for (let n = 0; n < 288; n++) {
                    const byte = data[n];
                    if (byte !== 0) {
                        for (let r = 0; r < 8; r++) {
                            if ((byte >> (7 - r)) & 1) {
                                const idx = 8 * n + r;
                                const col = idx % 64;
                                const row = Math.floor(idx / 64);
                                path.rect(col * cellW, row * cellH, cellW, cellH);
                            }
                        }
                    }
                }
                // 只有主画布更新缓存
                if (ctx === mosaicState.ctx) {
                    mosaicState.path = path;
                    mosaicState.cachedW = w;
                    mosaicState.cachedH = h;
                }
            }
            ctx.clip(path);

            // 离屏画布复用
            if (!mosaicState.offscreen) {
                mosaicState.offscreen = document.createElement('canvas');
                mosaicState.offscreen.width = 64;
                mosaicState.offscreen.height = 36;
            }

            // 获取视频元素 (多版本兼容)
            const videoEl = player.$videoElement || (player.video && player.video.$videoElement) || player.$video;
            if (videoEl) {
                const isVideo = videoEl.tagName && videoEl.tagName.toLowerCase() === 'video';
                const isReady = isVideo ? videoEl.readyState >= 2 : true;
                if (isReady) {
                    mosaicState.offscreen.getContext('2d').drawImage(videoEl, 0, 0, 64, 36);
                    ctx.imageSmoothingEnabled = false;
                    ctx.drawImage(mosaicState.offscreen, 0, 0, w, h);
                }
            }
            ctx.restore();
        };

        // 3. 实例方法
        player.setMosaic = (data) => {
            console.log('[JessibucaMosaicPlugin] setMosaic', !!data);
            mosaicState.data = data;
            mosaicState.path = null; // 重置路径
            ensureContainer();
            if (mosaicState.ctx) {
                mosaicState.ctx.clearRect(0, 0, canvas.width, canvas.height);
                if (data) {
                    render(mosaicState.ctx, canvas.width, canvas.height, data);
                }
            }
        };

        // Stub for compatibility
        player.drawMosaic = () => {
            // Internal logic is handled by timer, but core lib might call this.
        };

        // 4. 定时刷新 (10 FPS)
        let timer = setInterval(() => {
            // 检查player是否已销毁
            if (!player || player.destroyed || !player.$container) {
                clearInterval(timer);
                return;
            }
            
            ensureContainer();
            const ctx = mosaicState.ctx;
            if (!ctx) return;

            const w = player.$container.clientWidth;
            const h = player.$container.clientHeight;

            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
                mosaicState.path = null; // 尺寸变了，路径也要重算
            }

            ctx.clearRect(0, 0, w, h);
            
            if (mosaicState.data) {
                render(ctx, w, h, mosaicState.data);
            }
        }, 100);

        // 5. 截图钩子
        player._applyMosaicToCanvas = function (targetCanvas) {
            if (!mosaicState.data) return;
            console.log('[JessibucaMosaicPlugin] Applying mosaic to screenshot canvas');
            render(targetCanvas.getContext('2d'), targetCanvas.width, targetCanvas.height, mosaicState.data);
        };

        // 6. 销毁清理
        const cleanup = () => {
            if (timer) {
                clearInterval(timer);
                timer = null;
            }
            // 清理画布
            if (canvas.parentNode) {
                canvas.parentNode.removeChild(canvas);
            }
            // 清理引用
            mosaicState.ctx = null;
            mosaicState.offscreen = null;
        };

        // 注册销毁监听
        if (player.events && player.events.destroys) {
            player.events.destroys.push(cleanup);
        }
        
        // 额外的安全措施：如果player有destroy方法，包装它
        if (player.destroy && typeof player.destroy === 'function' && !player._mosaicDestroyWrapped) {
            const originalDestroy = player.destroy;
            player.destroy = function() {
                cleanup();
                originalDestroy.apply(this, arguments);
            };
            player._mosaicDestroyWrapped = true;
        }
    };
})(window);
