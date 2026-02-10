<!-- ========================= SECTION: Patches & Consolidation Layer ========================= -->

                            <!-- ========================= PATCH: experience_optimized_v2 ========================= -->
(() => {
                                    const TU = window.TU || {};
                                    (function () {
                                        const __p = ({
                                            id: 'experience_optimized_v2',
                                            order: 10,
                                            description: "交互/渲染体验优化（v2）",
                                            apply: () => {
                                                const TU = window.TU || {};
                                                const Game = TU.Game;
                                                const Renderer = TU.Renderer;
                                                const TouchController = TU.TouchController;

                                                // ───────────────────── Crosshair UX (移动端默认显示时避免左上角“悬空”) ─────────────────────
                                                try {
                                                    const style = document.createElement('style');
                                                    style.id = 'patch-crosshair-style';
                                                    style.textContent = `
            /* 默认隐藏（用 opacity 控制，不影响布局；兼容原有 display:block 的媒体查询） */
            #crosshair {
              opacity: 0;
              transform: scale(0.9);
              transition: opacity 140ms ease, transform 140ms ease;
            }
            #crosshair.crosshair-active { opacity: 1; transform: scale(1); }
            #crosshair.crosshair-idle { opacity: 0.55; transform: scale(0.95); }
          `;
                                                    document.head.appendChild(style);
                                                } catch { }

                                                // ───────────────────────── Patch TouchController：多指更稳 + 自适应摇杆半径 ─────────────────────────
                                                if (TouchController && TouchController.prototype) {
                                                    TouchController.prototype._init = function () {
                                                        const joystickEl = document.getElementById('joystick');
                                                        const thumbEl = document.getElementById('joystick-thumb');
                                                        const crosshairEl = document.getElementById('crosshair');

                                                        const canvas = this.game && this.game.canvas;

                                                        // 兼容：缺少关键节点则直接返回
                                                        if (!joystickEl || !thumbEl || !canvas) return;

                                                        // 让浏览器知道这里不会滚动（减少一些浏览器的触控延迟）
                                                        try { canvas.style.touchAction = 'none'; } catch { }
                                                        try { joystickEl.style.touchAction = 'none'; } catch { }

                                                        // 十字准星：默认透明，第一次设定目标后才显示
                                                        if (crosshairEl) {
                                                            crosshairEl.classList.remove('crosshair-active', 'crosshair-idle');
                                                        }

                                                        // 安全区（防误触）：根据 UI 实际位置动态计算
                                                        const safeRects = [];
                                                        const expandRect = (r, m) => ({ left: r.left - m, top: r.top - m, right: r.right + m, bottom: r.bottom + m });
                                                        const hitRect = (r, x, y) => (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);

                                                        const refreshSafeZones = () => {
                                                            safeRects.length = 0;

                                                            // joystick 安全区
                                                            try {
                                                                const jr = joystickEl.getBoundingClientRect();
                                                                const m = Math.max(18, jr.width * 0.18);
                                                                safeRects.push(expandRect(jr, m));

                                                                // 同步摇杆最大位移：跟随 joystick 尺寸
                                                                this._joyMaxDist = Math.max(30, Math.min(90, jr.width * 0.35));
                                                            } catch {
                                                                this._joyMaxDist = 50;
                                                            }

                                                            // action buttons 安全区
                                                            try {
                                                                const act = document.querySelector('.action-buttons');
                                                                if (act) {
                                                                    const ar = act.getBoundingClientRect();
                                                                    safeRects.push(expandRect(ar, 18));
                                                                }
                                                            } catch { }

                                                            // jump button 安全区
                                                            try {
                                                                const jc = document.querySelector('.jump-container');
                                                                if (jc) {
                                                                    const r = jc.getBoundingClientRect();
                                                                    safeRects.push(expandRect(r, 18));
                                                                }
                                                            } catch { }

                                                            // minimap 安全区（防止在边缘误触到画布瞄准）
                                                            try {
                                                                const mm = document.getElementById('minimap');
                                                                if (mm && mm.offsetParent !== null) {
                                                                    const r = mm.getBoundingClientRect();
                                                                    safeRects.push(expandRect(r, 14));
                                                                }
                                                            } catch { }
                                                        };

                                                        this._refreshSafeZones = refreshSafeZones;
                                                        refreshSafeZones();
                                                        window.addEventListener('resize', refreshSafeZones, { passive: true });
                                                        window.addEventListener('orientationchange', refreshSafeZones, { passive: true });

                                                        const findTouch = (touchList, id) => {
                                                            if (!touchList) return null;
                                                            for (let i = 0; i < touchList.length; i++) {
                                                                const t = touchList[i];
                                                                if (t && t.identifier === id) return t;
                                                            }
                                                            return null;
                                                        };

                                                        const inSafeZone = (x, y) => {
                                                            for (let i = 0; i < safeRects.length; i++) {
                                                                if (hitRect(safeRects[i], x, y)) return true;
                                                            }
                                                            return false;
                                                        };

                                                        // ── Joystick：绑定自己的 touchId，避免与准星/按钮互相抢
                                                        this.joystick.touchId = null;

                                                        joystickEl.addEventListener('touchstart', (e) => {
                                                            // 防止页面滑动/缩放
                                                            e.preventDefault();

                                                            // 已经有 joystick touch 在控制时，不抢占
                                                            if (this.joystick.touchId !== null) return;

                                                            const t = e.changedTouches && e.changedTouches[0];
                                                            if (!t) return;

                                                            this.joystick.touchId = t.identifier;
                                                            this.joystick.active = true;

                                                            // joystick 基准点：固定在底座中心
                                                            const rect = joystickEl.getBoundingClientRect();
                                                            this.joystick.startX = rect.left + rect.width / 2;
                                                            this.joystick.startY = rect.top + rect.height / 2;

                                                            this._updateJoystick(t.clientX, t.clientY, thumbEl);
                                                        }, { passive: false });

                                                        joystickEl.addEventListener('touchmove', (e) => {
                                                            e.preventDefault();
                                                            if (!this.joystick.active || this.joystick.touchId === null) return;

                                                            const t = findTouch(e.touches, this.joystick.touchId) || findTouch(e.changedTouches, this.joystick.touchId);
                                                            if (!t) return;

                                                            this._updateJoystick(t.clientX, t.clientY, thumbEl);
                                                        }, { passive: false });

                                                        const endJoy = (e) => {
                                                            e.preventDefault();
                                                            if (this.joystick.touchId === null) return;

                                                            // 只有结束了 joystick 自己的 touch 才归零
                                                            const ended = findTouch(e.changedTouches, this.joystick.touchId);
                                                            if (!ended) return;

                                                            this.joystick.active = false;
                                                            this.joystick.touchId = null;
                                                            this.joystick.dx = 0;
                                                            this.joystick.dy = 0;
                                                            thumbEl.style.transform = 'translate(-50%, -50%)';
                                                        };

                                                        joystickEl.addEventListener('touchend', endJoy, { passive: false });
                                                        joystickEl.addEventListener('touchcancel', endJoy, { passive: false });

                                                        // ── Buttons：沿用原有逻辑
                                                        this._setupButton('btn-jump', 'jump');
                                                        this._setupButton('btn-mine', 'mine');
                                                        this._setupButton('btn-place', 'place');

                                                        // ── Crosshair：允许“设定一次目标后松手继续挖/放”
                                                        const setCrosshairState = (state) => {
                                                            if (!crosshairEl) return;
                                                            crosshairEl.classList.toggle('crosshair-active', state === 'active');
                                                            crosshairEl.classList.toggle('crosshair-idle', state === 'idle');
                                                            if (state === 'hidden') crosshairEl.classList.remove('crosshair-active', 'crosshair-idle');
                                                        };

                                                        canvas.addEventListener('touchstart', (e) => {
                                                            // 阻止双指缩放/滚动（尤其 iOS）
                                                            e.preventDefault();

                                                            if (!e.changedTouches) return;

                                                            // 如果当前没有正在拖动的准星，就从新 touch 中挑一个合适的
                                                            if (this.targetTouchId === null) {
                                                                for (let i = 0; i < e.changedTouches.length; i++) {
                                                                    const t = e.changedTouches[i];
                                                                    if (!t) continue;

                                                                    // 过滤掉靠近摇杆/按钮/小地图的触点，防误触
                                                                    if (inSafeZone(t.clientX, t.clientY)) continue;

                                                                    this.targetTouchId = t.identifier;
                                                                    if (crosshairEl) {
                                                                        this._updateCrosshair(t.clientX, t.clientY, crosshairEl);
                                                                        // 第一次设定目标：开启 hasTarget
                                                                        this.crosshair.visible = true;
                                                                        setCrosshairState('active');
                                                                    }
                                                                    break;
                                                                }
                                                            } else {
                                                                // 已在拖动：不抢占
                                                            }
                                                        }, { passive: false });

                                                        canvas.addEventListener('touchmove', (e) => {
                                                            e.preventDefault();
                                                            if (this.targetTouchId === null) return;

                                                            const t = findTouch(e.touches, this.targetTouchId) || findTouch(e.changedTouches, this.targetTouchId);
                                                            if (!t || !crosshairEl) return;

                                                            this._updateCrosshair(t.clientX, t.clientY, crosshairEl);
                                                            // 正在拖动时保持 active
                                                            if (this.crosshair.visible) setCrosshairState('active');
                                                        }, { passive: false });

                                                        const endCross = (e) => {
                                                            e.preventDefault();
                                                            if (this.targetTouchId === null) return;

                                                            const ended = findTouch(e.changedTouches, this.targetTouchId);
                                                            if (!ended) return;

                                                            this.targetTouchId = null;
                                                            // 松手后：保留目标点，但变为 idle（更不遮挡）
                                                            if (this.crosshair.visible) setCrosshairState('idle');
                                                        };

                                                        canvas.addEventListener('touchend', endCross, { passive: false });
                                                        canvas.addEventListener('touchcancel', endCross, { passive: false });
                                                    };

                                                    // 自适应摇杆半径（maxDist 与 UI 尺寸匹配）
                                                    TouchController.prototype._updateJoystick = function (tx, ty, thumbEl) {
                                                        let dx = tx - this.joystick.startX;
                                                        let dy = ty - this.joystick.startY;

                                                        const maxDist = (typeof this._joyMaxDist === 'number' && isFinite(this._joyMaxDist)) ? this._joyMaxDist : 50;
                                                        const dist = Math.sqrt(dx * dx + dy * dy);

                                                        if (dist > maxDist) {
                                                            dx = dx / dist * maxDist;
                                                            dy = dy / dist * maxDist;
                                                        }

                                                        this.joystick.dx = dx / maxDist;
                                                        this.joystick.dy = dy / maxDist;

                                                        thumbEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
                                                    };

                                                    // Crosshair：只做坐标更新（与原逻辑兼容）
                                                    TouchController.prototype._updateCrosshair = function (x, y, el) {
                                                        this.crosshair.x = x;
                                                        this.crosshair.y = y;
                                                        // 40x40
                                                        el.style.left = (x - 20) + 'px';
                                                        el.style.top = (y - 20) + 'px';
                                                    };
                                                }

                                                // ───────────────────────── Patch Renderer：缓存天空渐变 + 星星更省 + 视差降采样 ─────────────────────────
                                                if (Renderer && Renderer.prototype) {
                                                    const origResize = Renderer.prototype.resize;
                                                    Renderer.prototype.resize = function () {
                                                        origResize.call(this);
                                                        // 尺寸变化时清空缓存
                                                        this._skyGrad = null;
                                                        this._skyBucket = -1;
                                                        this._skyGradH = 0;

                                                        this._stars = null;
                                                        this._starsW = 0;
                                                        this._starsH = 0;
                                                        this._starsCount = 0;

                                                        this._parallaxGrad = null;
                                                        this._parallaxGradH = 0;
                                                    };

                                                    Renderer.prototype._ensureStars = function () {
                                                        const want = (this.lowPower ? 40 : 80);
                                                        if (this._stars && this._starsCount === want && this._starsW === this.w && this._starsH === this.h) return;

                                                        const stars = new Array(want);
                                                        const w = Math.max(1, this.w);
                                                        const h = Math.max(1, this.h * 0.5);

                                                        // 保持“看起来随机但稳定”的分布：沿用原有的取模方案
                                                        for (let i = 0; i < want; i++) {
                                                            const sx = (12345 * i * 17) % w;
                                                            const sy = (12345 * i * 31) % h;
                                                            const size = (i % 3) + 1;
                                                            const phase = i * 1.73;
                                                            const baseA = 0.55 + (i % 7) * 0.05; // 0.55~0.85
                                                            stars[i] = { x: sx, y: sy, s: size, p: phase, a: baseA };
                                                        }

                                                        this._stars = stars;
                                                        this._starsW = this.w;
                                                        this._starsH = this.h;
                                                        this._starsCount = want;
                                                    };

                                                    Renderer.prototype._getSkyBucket = function (time) {
                                                        if (time < 0.2) return 0;      // night
                                                        if (time < 0.3) return 1;      // dawn
                                                        if (time < 0.7) return 2;      // day
                                                        if (time < 0.8) return 3;      // dusk
                                                        return 0;                      // night
                                                    };

                                                    Renderer.prototype._ensureSkyGradient = function (bucket) {
                                                        if (this._skyGrad && this._skyBucket === bucket && this._skyGradH === this.h) return;

                                                        const ctx = this.ctx;
                                                        let colors;
                                                        if (bucket === 0) colors = ['#0c0c1e', '#1a1a2e', '#16213e'];
                                                        else if (bucket === 1) colors = ['#1a1a2e', '#4a1942', '#ff6b6b'];
                                                        else if (bucket === 2) colors = ['#74b9ff', '#81ecec', '#dfe6e9'];
                                                        else colors = ['#6c5ce7', '#fd79a8', '#ffeaa7'];

                                                        const grad = ctx.createLinearGradient(0, 0, 0, this.h * 0.7);
                                                        grad.addColorStop(0, colors[0]);
                                                        grad.addColorStop(0.5, colors[1]);
                                                        grad.addColorStop(1, colors[2]);

                                                        this._skyGrad = grad;
                                                        this._skyBucket = bucket;
                                                        this._skyGradH = this.h;
                                                    };

                                                    // 覆写天空渲染：同视觉，少分配/少字符串/少 arc
                                                    Renderer.prototype.renderSky = function (cam, time) {
                                                        const ctx = this.ctx;

                                                        // —— 平滑天空过渡：在关键时间点附近，用两套渐变叠加做 smoothstep 淡入淡出 ——
                                                        const transitions = this._skyTransitions || (this._skyTransitions = [
                                                            { at: 0.2, from: 0, to: 1, w: 0.04 }, // night -> dawn
                                                            { at: 0.3, from: 1, to: 2, w: 0.04 }, // dawn -> day
                                                            { at: 0.7, from: 2, to: 3, w: 0.04 }, // day -> dusk
                                                            { at: 0.8, from: 3, to: 0, w: 0.04 }  // dusk -> night
                                                        ]);

                                                        let bucketA = this._getSkyBucket(time);
                                                        let bucketB = bucketA;
                                                        let blend = 0;

                                                        for (let i = 0; i < transitions.length; i++) {
                                                            const tr = transitions[i];
                                                            const a = tr.at - tr.w, b = tr.at + tr.w;
                                                            if (time >= a && time <= b) {
                                                                bucketA = tr.from;
                                                                bucketB = tr.to;
                                                                blend = Utils.smoothstep(a, b, time);
                                                                break;
                                                            }
                                                        }

                                                        // 底层渐变
                                                        this._ensureSkyGradient(bucketA);
                                                        const gradA = this._skyGrad;
                                                        ctx.fillStyle = gradA;
                                                        ctx.fillRect(0, 0, this.w, this.h);

                                                        // 叠加渐变（仅在过渡期）
                                                        if (blend > 0.001 && bucketB !== bucketA) {
                                                            this._ensureSkyGradient(bucketB);
                                                            const gradB = this._skyGrad;
                                                            ctx.save();
                                                            ctx.globalAlpha = blend;
                                                            ctx.fillStyle = gradB;
                                                            ctx.fillRect(0, 0, this.w, this.h);
                                                            ctx.restore();
                                                        }

                                                        const night = Utils.nightFactor(time);

                                                        // 星星：夜晚按 nightFactor 平滑淡入淡出（避免“瞬间出现/消失”）
                                                        if (night > 0.01) {
                                                            const baseAlpha = night * 0.8;
                                                            this._ensureStars();
                                                            const stars = this._stars;
                                                            const now = Date.now() * 0.003;

                                                            ctx.save();
                                                            for (let i = 0; i < stars.length; i++) {
                                                                const s = stars[i];
                                                                const twinkle = Math.sin(now + i) * 0.3 + 0.7;
                                                                ctx.globalAlpha = baseAlpha * twinkle;
                                                                ctx.fillStyle = '#fff';
                                                                // fillRect 比 arc 省
                                                                ctx.fillRect(s.x, s.y, s.size, s.size);
                                                            }
                                                            ctx.restore();
                                                        }

                                                        // 太阳/月亮：使用透明度做平滑交接
                                                        const cx = this.w * ((time + 0.25) % 1);
                                                        const cy = 80 + Math.sin(((time + 0.25) % 1) * Math.PI) * -60;

                                                        const sunAlpha = Utils.smoothstep(0.18, 0.26, time) * (1 - Utils.smoothstep(0.74, 0.82, time));
                                                        const moonAlpha = night;

                                                        if (sunAlpha > 0.001) {
                                                            ctx.save();
                                                            ctx.globalAlpha = sunAlpha;

                                                            const sunGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 60);
                                                            sunGlow.addColorStop(0, 'rgba(255, 255, 200, 1)');
                                                            sunGlow.addColorStop(0.2, 'rgba(255, 220, 100, 0.8)');
                                                            sunGlow.addColorStop(0.5, 'rgba(255, 180, 50, 0.3)');
                                                            sunGlow.addColorStop(1, 'rgba(255, 150, 0, 0)');
                                                            ctx.fillStyle = sunGlow;
                                                            ctx.beginPath();
                                                            ctx.arc(cx, cy, 60, 0, Math.PI * 2);
                                                            ctx.fill();

                                                            ctx.fillStyle = '#FFF';
                                                            ctx.beginPath();
                                                            ctx.arc(cx, cy, 25, 0, Math.PI * 2);
                                                            ctx.fill();

                                                            ctx.restore();
                                                        }

                                                        if (moonAlpha > 0.001) {
                                                            ctx.save();
                                                            ctx.globalAlpha = moonAlpha;

                                                            const moonGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 40);
                                                            moonGlow.addColorStop(0, 'rgba(230, 230, 255, 1)');
                                                            moonGlow.addColorStop(0.5, 'rgba(200, 200, 255, 0.3)');
                                                            moonGlow.addColorStop(1, 'rgba(150, 150, 255, 0)');
                                                            ctx.fillStyle = moonGlow;
                                                            ctx.beginPath();
                                                            ctx.arc(cx, cy, 40, 0, Math.PI * 2);
                                                            ctx.fill();

                                                            ctx.fillStyle = '#E8E8F0';
                                                            ctx.beginPath();
                                                            ctx.arc(cx, cy, 18, 0, Math.PI * 2);
                                                            ctx.fill();

                                                            ctx.fillStyle = 'rgba(200, 200, 210, 0.5)';
                                                            ctx.beginPath();
                                                            ctx.arc(cx - 5, cy - 3, 4, 0, Math.PI * 2);
                                                            ctx.arc(cx + 6, cy + 5, 3, 0, Math.PI * 2);
                                                            ctx.fill();

                                                            ctx.restore();
                                                        }
                                                    };

                                                    // 覆写视差：低功耗时减少采样点/层数（更省）
                                                    Renderer.prototype.renderParallax = function (cam, time) {
                                                        renderParallaxMountains(this, cam, time);
                                                    };

                                                    // 覆写世界渲染：暗角 LUT 只在 levels 变化时构建（每帧少 256 次循环）
                                                    const buildDarkLUT = (levels, nightBonus) => {
                                                        const lut = new Float32Array(256);
                                                        for (let i = 0; i < 256; i++) {
                                                            const darkness = 1 - (i / levels);
                                                            let totalDark = darkness * 0.6 + nightBonus;
                                                            if (totalDark > 0.88) totalDark = 0.88;
                                                            lut[i] = (totalDark > 0.05) ? totalDark : 0;
                                                        }
                                                        return lut;
                                                    };

                                                    Renderer.prototype.renderWorld = function (world, cam, time) {
                                                        const ctx = this.ctx;
                                                        const ts = CONFIG.TILE_SIZE;

                                                        let startX = Math.floor(cam.x / ts) - 1;
                                                        let startY = Math.floor(cam.y / ts) - 1;
                                                        let endX = startX + Math.ceil(this.w / ts) + 2;
                                                        let endY = startY + Math.ceil(this.h / ts) + 2;

                                                        if (startX < 0) startX = 0;
                                                        if (startY < 0) startY = 0;
                                                        if (endX >= world.w) endX = world.w - 1;
                                                        if (endY >= world.h) endY = world.h - 1;

                                                        const tiles = world.tiles;
                                                        const light = world.light;

                                                        const camCeilX = Math.ceil(cam.x);
                                                        const camCeilY = Math.ceil(cam.y);

                                                        const night = Utils.nightFactor(time);
                                                        const qNight = Math.round(night * 100) / 100;
                                                        const levels = CONFIG.LIGHT_LEVELS;

                                                        if (!this._darkAlphaLUTDay || this._darkAlphaLUTLevels !== levels) {
                                                            this._darkAlphaLUTLevels = levels;
                                                            this._darkAlphaLUTDay = buildDarkLUT(levels, 0);
                                                            this._darkAlphaLUTNight = buildDarkLUT(levels, 0.2);
                                                        }
                                                        let lut = this._darkAlphaLUTBlend;
                                                        if (!lut || this._darkAlphaLUTBlendNight !== qNight || this._darkAlphaLUTBlendLevels !== levels) {
                                                            lut = this._darkAlphaLUTBlend || (this._darkAlphaLUTBlend = new Float32Array(256));
                                                            for (let i = 0; i < 256; i++) {
                                                                lut[i] = this._darkAlphaLUTDay[i] + (this._darkAlphaLUTNight[i] - this._darkAlphaLUTDay[i]) * qNight;
                                                            }
                                                            this._darkAlphaLUTBlendNight = qNight;
                                                            this._darkAlphaLUTBlendLevels = levels;
                                                        }

                                                        ctx.globalAlpha = 1;
                                                        ctx.fillStyle = 'rgb(10,5,20)';

                                                        for (let x = startX; x <= endX; x++) {
                                                            const colTiles = tiles[x];
                                                            const colLight = light[x];
                                                            for (let y = startY; y <= endY; y++) {
                                                                const block = colTiles[y];
                                                                if (block === BLOCK.AIR) continue;

                                                                const tex = this.textures.get(block);
                                                                const px = x * ts - camCeilX;
                                                                const py = y * ts - camCeilY;

                                                                const bl = BLOCK_LIGHT[block];
                                                                if (this.enableGlow && bl > 5 && tex) {
                                                                    ctx.save();
                                                                    ctx.shadowColor = BLOCK_COLOR[block];
                                                                    ctx.shadowBlur = bl * 2;
                                                                    ctx.drawImage(tex, px, py);
                                                                    ctx.restore();
                                                                } else if (tex) {
                                                                    ctx.drawImage(tex, px, py);
                                                                }

                                                                const a = lut[colLight[y]];
                                                                if (a) {
                                                                    ctx.globalAlpha = a;
                                                                    ctx.fillRect(px, py, ts, ts);
                                                                    ctx.globalAlpha = 1;
                                                                }
                                                            }
                                                        }

                                                        ctx.globalAlpha = 1;
                                                    };
                                                    // ───────────────────────── PostFX：色彩分级 / 氛围雾化 / 暗角 / 电影颗粒 ─────────────────────────
                                                    // 目标：在不引入昂贵像素级后处理（getImageData）的前提下，显著提升“质感”和层次
                                                    Renderer.prototype._ensureGrain = function () {
                                                        const size = 128; // 小纹理 + repeat，成本低
                                                        if (!this._grainCanvas) {
                                                            this._grainCanvas = document.createElement('canvas');
                                                            this._grainCanvas.width = size;
                                                            this._grainCanvas.height = size;
                                                            this._grainCtx = this._grainCanvas.getContext('2d', { alpha: true });
                                                            this._grainFrame = 0;
                                                            this._grainPattern = null;
                                                        }
                                                        // 每隔若干帧刷新一次噪声，避免每帧随机成本
                                                        const step = this.lowPower ? 18 : 10;
                                                        this._grainFrame = (this._grainFrame || 0) + 1;
                                                        if (!this._grainPattern || (this._grainFrame % step) === 0) {
                                                            const g = this._grainCtx;
                                                            const img = g.createImageData(size, size);
                                                            const d = img.data;
                                                            // LCG 伪随机（比 Math.random 更稳定更快）
                                                            let seed = (this._grainSeed = ((this._grainSeed || 1234567) * 1664525 + 1013904223) >>> 0);
                                                            for (let i = 0; i < d.length; i += 4) {
                                                                seed = (seed * 1664525 + 1013904223) >>> 0;
                                                                const v = (seed >>> 24); // 0..255
                                                                d[i] = v; d[i + 1] = v; d[i + 2] = v;
                                                                // 噪声 alpha：偏低，避免“脏屏”
                                                                d[i + 3] = 24 + (v & 15); // 24..39
                                                            }
                                                            g.putImageData(img, 0, 0);
                                                            this._grainPattern = this.ctx.createPattern(this._grainCanvas, 'repeat');
                                                        }
                                                    };

                                                    Renderer.prototype.applyPostFX = function (time, depth01, reducedMotion) {
                                                        const ctx = this.ctx;
                                                        if (!ctx || reducedMotion) return;
                                                        const w = this.w, h = this.h;
                                                        const lowFx = !!this.lowPower;

                                                        // Precompute vignette once per resize
                                                        if (!this._vignetteFx || this._vignetteFx.w !== w || this._vignetteFx.h !== h) {
                                                            const vc = document.createElement('canvas');
                                                            vc.width = Math.max(1, w);
                                                            vc.height = Math.max(1, h);
                                                            const vctx = vc.getContext('2d', { alpha: true });
                                                            const r = Math.max(w, h) * 0.75;
                                                            const g = vctx.createRadialGradient(w * 0.5, h * 0.5, r * 0.15, w * 0.5, h * 0.5, r);
                                                            g.addColorStop(0, 'rgba(0,0,0,0)');
                                                            g.addColorStop(1, 'rgba(0,0,0,1)');
                                                            vctx.fillStyle = g;
                                                            vctx.fillRect(0, 0, w, h);
                                                            this._vignetteFx = { c: vc, w, h };
                                                        }

                                                        // Ensure grain pattern exists (generated once)
                                                        if (!this._grainPattern && this._ensureGrain) this._ensureGrain();

                                                        const night = Utils.nightFactor(time);
                                                        const dusk = Math.max(0, 1 - Math.abs(time - 0.72) / 0.08);
                                                        const dawn = Math.max(0, 1 - Math.abs(time - 0.34) / 0.08);

                                                        // Cheap “grading” using only a few translucent overlays (no ctx.filter)
                                                        const warmA = Utils.clamp(dawn * 0.22 + dusk * 0.30, 0, 0.35);
                                                        const coolA = Utils.clamp(night * 0.28, 0, 0.35);
                                                        const fogA = Utils.clamp((depth01 * 0.10) + (night * 0.06), 0, 0.20);

                                                        ctx.save();

                                                        if (warmA > 0.001) {
                                                            ctx.globalAlpha = warmA;
                                                            ctx.fillStyle = 'rgba(255,180,90,1)';
                                                            ctx.fillRect(0, 0, w, h);
                                                        }
                                                        if (coolA > 0.001) {
                                                            ctx.globalAlpha = coolA;
                                                            ctx.fillStyle = 'rgba(90,150,255,1)';
                                                            ctx.fillRect(0, 0, w, h);
                                                        }
                                                        if (fogA > 0.001) {
                                                            ctx.globalAlpha = fogA;
                                                            ctx.fillStyle = 'rgba(24,28,36,1)';
                                                            ctx.fillRect(0, 0, w, h);
                                                        }

                                                        // Vignette
                                                        ctx.globalAlpha = (lowFx ? 0.16 : 0.24) + night * (lowFx ? 0.08 : 0.12);
                                                        ctx.drawImage(this._vignetteFx.c, 0, 0);

                                                        // Subtle grain (skip on low power)
                                                        if (this._grainPattern && !lowFx) {
                                                            ctx.globalAlpha = 0.045;
                                                            ctx.fillStyle = this._grainPattern;
                                                            ctx.fillRect(0, 0, w, h);
                                                        }

                                                        ctx.restore();
                                                    };

                                                }

                                                // ───────────────────────── Patch Game.render：修复未定义变量 + 减少重复取值 ─────────────────────────
                                                if (Game && Game.prototype) {
                                                    Game.prototype.render = function () {
                                                        // 防御性空值检查
                                                        if (!this.renderer) {
                                                            console.warn('[Renderer.render] Renderer not initialized');
                                                            return;
                                                        }
                                                        if (!this.world) {
                                                            console.warn('[Renderer.render] World not available');
                                                            return;
                                                        }

                                                        const cam = this._renderCamera || this.camera;
                                                        const renderer = this.renderer;
                                                        const settings = this.settings || {};
                                                        const p = this.player;
                                                        const ts = CONFIG.TILE_SIZE;

                                                        // 防御性相机检查
                                                        if (!cam || typeof cam.x !== 'number' || typeof cam.y !== 'number') {
                                                            console.warn('[Renderer.render] Invalid camera');
                                                            return;
                                                        }

                                                        renderer.clear();
                                                        renderer.renderSky(cam, this.timeOfDay);

                                                        // ── Mountain Rendering Patch v2 ──
                                                        // Single authoritative call site for mountains.
                                                        // Respects the user bgMountains toggle and autoQuality
                                                        // effective flag, but no longer skipped by
                                                        // reducedMotion / low-perf — those only affected the
                                                        // old parallax *scrolling* which is not relevant to
                                                        // the static mountain backdrop.
                                                        {
                                                            const gs = window.GAME_SETTINGS || settings;
                                                            const mtEnabled = (gs.bgMountains !== false) && (gs.__bgMountainsEffective !== false);
                                                            if (mtEnabled && typeof renderParallaxMountains === 'function') {
                                                                renderParallaxMountains(renderer, cam, this.timeOfDay);
                                                            }
                                                        }

                                                        renderer.renderWorld(this.world, cam, this.timeOfDay);

                                                        // 掉落物 / 粒子 / 玩家
                                                        this.droppedItems.render(renderer.ctx, cam, renderer.textures, this.timeOfDay);
                                                        if (settings.particles) this.particles.render(renderer.ctx, cam);
                                                        p.render(renderer.ctx, cam);

                                                        // 高亮：取当前输入（移动端优先 touch 输入）
                                                        const input = (this.isMobile && this.touchController && this._latestTouchInput) ? this._latestTouchInput : this.input;

                                                        const sx = (typeof input.targetX === 'number') ? input.targetX : input.mouseX;
                                                        const sy = (typeof input.targetY === 'number') ? input.targetY : input.mouseY;

                                                        const safeSX = Number.isFinite(sx) ? sx : (p.cx() - cam.x);
                                                        const safeSY = Number.isFinite(sy) ? sy : (p.cy() - cam.y);

                                                        const worldX = safeSX + cam.x;
                                                        const worldY = safeSY + cam.y;

                                                        let tileX = Math.floor(worldX / ts);
                                                        let tileY = Math.floor(worldY / ts);
                                                        if (this.isMobile && settings.aimAssist) {
                                                            tileX = Math.floor((worldX + ts * 0.5) / ts);
                                                            tileY = Math.floor((worldY + ts * 0.5) / ts);
                                                        }

                                                        const dx = worldX - p.cx();
                                                        const dy = worldY - p.cy();
                                                        const reachPx = CONFIG.REACH_DISTANCE * ts;
                                                        const inRange = (dx * dx + dy * dy) <= (reachPx * reachPx);

                                                        if (tileX >= 0 && tileX < this.world.w && tileY >= 0 && tileY < this.world.h) {
                                                            renderer.renderHighlight(tileX, tileY, cam, inRange);
                                                        }

                                                        // PostFX：提升整体质感（色彩分级/雾化/暗角/颗粒），默认开启
                                                        if (renderer.applyPostFX) {
                                                            const depth01 = Utils.clamp((p.y + p.h * 0.5) / (this.world.h * ts), 0, 1);
                                                            renderer.applyPostFX(this.timeOfDay, depth01, !!settings.reducedMotion);
                                                        }

                                                        // 小地图（折叠时完全跳过）
                                                        const minimapVisible = !(window.TU && window.TU.MINIMAP_VISIBLE === false);
                                                        if (settings.minimap && minimapVisible && this.minimap) {
                                                            this.minimap.update();
                                                            this.minimap.render(p.x, p.y);
                                                        }
                                                    };
                                                }
                                            }
                                        }); try { __p && __p.apply && __p.apply(); } catch (e) { console.warn('[TU merge] patch apply failed', __p && __p.id, e); }
                                    })();
                                })();
<!-- ========================= MODULE: weather_inventory_enhanced ========================= -->
(() => {
                                    'use strict';
                                    const TU = window.TU || {};

                                    // ───────────────────────── Game: simple dynamic weather (rain/snow) + tone
                                    const Game = TU.Game;
                                    if (Game && Game.prototype && !Game.prototype._updateWeather) {
                                        function mulberry32(a) {
                                            return function () {
                                                a |= 0;
                                                a = (a + 0x6D2B79F5) | 0;
                                                let t = Math.imul(a ^ (a >>> 15), 1 | a);
                                                t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
                                                return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
                                            };
                                        }

                                        Game.prototype._updateWeather = function (dtMs) {
                                            const settings = this.settings || {};
                                            const reducedMotion = !!settings.reducedMotion;

                                            // 统一 dt（ms），做上限保护
                                            const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() :
                                                Date.now();
                                            const dt = Math.min(1000, Math.max(0, dtMs || 0));

                                            // 初始化 weather 对象（支持：clear / rain / snow / thunder / bloodmoon）
                                            if (!this.weather) {
                                                this.weather = {
                                                    type: 'clear',
                                                    intensity: 0,
                                                    targetIntensity: 0,
                                                    nextType: 'clear',
                                                    nextIntensity: 0,
                                                    lightning: 0
                                                };
                                            }
                                            const w = this.weather;

                                            if (!Number.isFinite(w.intensity)) w.intensity = 0;
                                            if (!Number.isFinite(w.targetIntensity)) w.targetIntensity = 0;
                                            if (!Number.isFinite(w.nextIntensity)) w.nextIntensity = 0;
                                            if (!Number.isFinite(w.lightning)) w.lightning = 0;
                                            if (!w.type) w.type = 'clear';
                                            if (!w.nextType) w.nextType = w.type;

                                            // 若关闭环境粒子或减少动画：直接清空天气（并同步关闭音效/后期参数）
                                            if (reducedMotion || !settings.ambient) {
                                                w.type = 'clear';
                                                w.intensity = 0;
                                                w.targetIntensity = 0;
                                                w.nextType = 'clear';
                                                w.nextIntensity = 0;
                                                w.lightning = 0;

                                                if (document && document.body) {
                                                    document.body.classList.remove('weather-on', 'weather-rain', 'weather-snow',
                                                        'weather-thunder', 'weather-bloodmoon');
                                                }
                                                if (document && document.documentElement && document.documentElement.style) {
                                                    const st = document.documentElement.style;
                                                    st.setProperty('--weather-hue', '0deg');
                                                    st.setProperty('--weather-sat', '1');
                                                    st.setProperty('--weather-bright', '1');
                                                    st.setProperty('--weather-contrast', '1');
                                                }

                                                // 全局天气后期参数：回到默认
                                                const fx0 = window.TU_WEATHER_FX || (window.TU_WEATHER_FX = {});
                                                fx0.type = 'clear';
                                                fx0.intensity = 0;
                                                fx0.gloom = 0;
                                                fx0.lightning = 0;
                                                fx0.shadowColor = 'rgb(10,5,20)';
                                                fx0.postMode = 'source-over';
                                                fx0.postR = 0; fx0.postG = 0; fx0.postB = 0; fx0.postA = 0;

                                                // 音频（合成雨声）停用
                                                if (this.audio && typeof this.audio.updateWeatherAmbience === 'function') {
                                                    this.audio.updateWeatherAmbience(dt, w);
                                                }
                                                return;
                                            }

                                            // RNG（与 seed 绑定，保持可复现）
                                            if (!this._weatherRng) {
                                                const seed = (Number.isFinite(this.seed) ? this.seed : ((Math.random() * 1e9) | 0)) >>> 0;
                                                this._weatherRng = mulberry32(seed ^ 0x9E3779B9);
                                            }
                                            const rng = this._weatherRng;

                                            if (!this._weatherNextAt) this._weatherNextAt = now + 8000 + rng() * 12000;

                                            const t = this.timeOfDay || 0;
                                            const night = (typeof Utils !== 'undefined' && Utils.nightFactor) ? Utils.nightFactor(t) :
                                                0;

                                            // 血月：只在夜晚触发，触发后尽量持续到天亮
                                            if (w.type === 'bloodmoon') {
                                                w.nextType = 'bloodmoon';
                                                w.nextIntensity = 1;
                                                w.targetIntensity = 1;

                                                // 天亮后开始淡出到 clear
                                                if (night < 0.18) {
                                                    w.nextType = 'clear'; w.nextIntensity = 0; w.targetIntensity = 0; //
                                // 允许后续重新滚天气
 if (!this._weatherNextAt || this._weatherNextAt - now > 15000) {
                                                        this._weatherNextAt = now + 8000 + rng() * 12000;
                                                    }
                                                } else {
                                                    // 血月期间，不频繁重新决策
                                                    if (this._weatherNextAt < now) this._weatherNextAt = now + 60000;
                                                }
                                            } // 决策新的天气目标（非血月时）
 if
                                            (w.type !== 'bloodmoon' && now >= this._weatherNextAt) {
                                                // dawn/dusk 略提高下雨概率；夜晚略提高下雪概率；深夜少量概率触发血月
                                                const dawn = Math.max(0, 1 - Math.abs(t - 0.28) / 0.14);
                                                const dusk = Math.max(0, 1 - Math.abs(t - 0.72) / 0.14);

                                                let pRain = 0.10 + (dawn + dusk) * 0.10;
                                                let pSnow = 0.05 + night * 0.05;

                                                // 血月概率：只在较深夜晚才可能出现
                                                let pBlood = 0;
                                                if (night > 0.55) pBlood = Math.min(0.03, 0.022 * night);

                                                pRain = Math.min(0.28, Math.max(0, pRain));
                                                pSnow = Math.min(0.16, Math.max(0, pSnow));

                                                // 选择类型（血月优先级最高）
                                                const r = rng();
                                                let nextType = 'clear';
                                                if (pBlood > 0 && r < pBlood) { nextType = 'bloodmoon'; } else {
                                                    const rr = r - pBlood;
                                                    if (rr < pSnow) nextType = 'snow'; else if (rr < pSnow + pRain) { // 雷雨：rain
                                                        // 的一个更“压抑”的分支
 const pThunder = 0.38 + night * 0.22; nextType = (rng() < pThunder)
                                                            ? 'thunder' : 'rain';
                                                    }
                                                } const nextIntensity = (nextType === 'clear') ? 0 :
                                                    (nextType === 'bloodmoon') ? 1 : (0.25 + rng() * 0.75); w.nextType = nextType;
                                                w.nextIntensity = nextIntensity; // 换天气：先淡出，再切换类型，再淡入 if (w.type !==nextType)
                                                if (w.type !== nextType) w.targetIntensity = 0; else w.targetIntensity = nextIntensity; // 下一次变更：18~45 秒
                                                this._weatherNextAt = now + 18000 + rng() * 27000;
                                            }
                                            // 当强度足够低时允许切换类型
                                            if (w.type
                                        !== w.nextType && w.intensity < 0.04 && w.targetIntensity === 0) {
                                                w.type = w.nextType; w.targetIntensity = w.nextIntensity;
                                            }
                                            // 平滑插值强度（指数趋近，防止 dt 抖动导致跳变）
                                            const tau = 650; // ms
                                            const k = 1 - Math.exp(-dt / tau);
                                            w.intensity += (w.targetIntensity - w.intensity) * k;
                                            if (Math.abs(w.intensity) < 0.001) w.intensity = 0;
                                            // 雷雨闪电：使用极短的闪光衰减（配合后期 / 光照 LUT）
                                            if (w.type === 'thunder' && w.intensity > 0.12) {
                                                if (!w._lightningNextAt) w._lightningNextAt = now + 1200 + rng() * 2800;
                                                if (now >= w._lightningNextAt) {
                                                    w.lightning = 1;
                                                    w._lightningNextAt = now + 1800 + rng() * 6500;
                                                }
                                            }
                                            if (w.lightning > 0) {
                                                w.lightning -= dt / 220;
                                                if (w.lightning < 0) w.lightning = 0;
                                            } // 应用 UI / CSS 色调（仅 rain/snow 使用轻量 CSS
                                            // filter；血月 / 雷雨交给 Renderer 的 LUT + postFX）
 const key = w.type + ':' +
                                                Math.round(w.intensity * 100) + ':' + Math.round(w.lightning * 100); if (key
                                                    !== this._weatherAppliedKey) {
                                                        this._weatherAppliedKey = key; const
                                                            cssOn = w.intensity > 0.06 && (w.type === 'rain' || w.type === 'snow');

                                                if (document && document.body) {
                                                    document.body.classList.toggle('weather-on', cssOn);
                                                    document.body.classList.toggle('weather-rain', cssOn && w.type === 'rain');
                                                    document.body.classList.toggle('weather-snow', cssOn && w.type === 'snow');

                                                    // 新增类型：用于 DOM 粒子/状态展示（不驱动 CSS filter）
                                                    document.body.classList.toggle('weather-thunder', w.type === 'thunder' &&
                                                        w.intensity > 0.06);
                                                    document.body.classList.toggle('weather-bloodmoon', w.type === 'bloodmoon'
                                                        && w.intensity > 0.06);
                                                }

                                                if (document && document.documentElement && document.documentElement.style) {
                                                    const st = document.documentElement.style;

                                                    if (!cssOn) {
                                                        st.setProperty('--weather-hue', '0deg');
                                                        st.setProperty('--weather-sat', '1');
                                                        st.setProperty('--weather-bright', '1');
                                                        st.setProperty('--weather-contrast', '1');
                                                    } else if (w.type === 'rain') {
                                                        st.setProperty('--weather-hue', (-6 * w.intensity).toFixed(1) + 'deg');
                                                        st.setProperty('--weather-sat', (1 - 0.10 * w.intensity).toFixed(3));
                                                        st.setProperty('--weather-bright', (1 - 0.10 * w.intensity).toFixed(3));
                                                        st.setProperty('--weather-contrast', (1 + 0.10 * w.intensity).toFixed(3));
                                                    } else if (w.type === 'snow') {
                                                        st.setProperty('--weather-hue', (4 * w.intensity).toFixed(1) + 'deg');
                                                        st.setProperty('--weather-sat', (1 - 0.06 * w.intensity).toFixed(3));
                                                        st.setProperty('--weather-bright', (1 + 0.08 * w.intensity).toFixed(3));
                                                        st.setProperty('--weather-contrast', (1 + 0.06 * w.intensity).toFixed(3));
                                                    }
                                                }
                                            }

                                            // ───────────────────────── Renderer 联动参数：BLOCK_LIGHT_LUT + postProcess
                                            // 色偏（供渲染阶段读取）
                                            const fx = window.TU_WEATHER_FX || (window.TU_WEATHER_FX = {});
                                            fx.type = w.type;
                                            fx.intensity = w.intensity;
                                            fx.lightning = w.lightning;

                                            // gloom：驱动光照 LUT（越大越压抑）
                                            let gloom = 0;
                                            if (w.type === 'thunder') {
                                                gloom = 0.18 + w.intensity * 0.45;
                                            } else if (w.type === 'bloodmoon') {
                                                gloom = w.intensity * (0.25 + 0.38 * night);
                                            }
                                            // clamp 0..0.75
                                            if (gloom < 0) gloom = 0; if (gloom > 0.75) gloom = 0.75;
                                            fx.gloom = gloom;

                                            // 阴影底色（暗角遮罩用）
                                            fx.shadowColor = (w.type === 'bloodmoon') ? 'rgb(30,0,6)'
                                                : (w.type === 'thunder') ? 'rgb(6,10,22)'
                                                    : 'rgb(10,5,20)';

                                            // postFX 色偏参数（在 applyPostFX 末尾叠加）
                                            if (w.type === 'thunder') {
                                                fx.postMode = 'multiply';
                                                fx.postR = 70; fx.postG = 90; fx.postB = 125;
                                                fx.postR = 70; fx.postG = 90; fx.postB = 125;
                                                fx.postA = Math.min(0.26, 0.08 + 0.16 * w.intensity);
                                            } else if (w.type === 'bloodmoon') {
                                                fx.postMode = 'source-over';
                                                fx.postR = 160; fx.postG = 24; fx.postB = 34;
                                                fx.postA = Math.min(0.30, 0.06 + 0.22 * w.intensity);
                                            } else {
                                                fx.postMode = 'source-over';
                                                fx.postR = 0; fx.postG = 0; fx.postB = 0; fx.postA = 0;
                                            }

                                            // 音频：合成雨声（与 rain/thunder 粒子强度同步）
                                            if (this.audio && typeof this.audio.updateWeatherAmbience ===
                                                'function') {
                                                this.audio.updateWeatherAmbience(dt, w);
                                            }
                                        };
                                    }

                                    // ───────────────────────── Inventory: PointerEvents drag & drop swap
                                    (mobile - friendly)
                                    const InventoryUI = TU.InventoryUI || window.InventoryUI;
                                    if (InventoryUI && InventoryUI.prototype &&
                                        !InventoryUI.prototype.__dragDropPatched) {
                                        const proto = InventoryUI.prototype;
                                        proto.__dragDropPatched = true;

                                        proto._slotIndexFromPoint = function (clientX, clientY) {
                                            const el = document.elementFromPoint(clientX, clientY);
                                            if (!el) return -1;
                                            const slot = el.closest ? el.closest('.inv-slot') : null;
                                            if (!slot) return -1;
                                            const idx = parseInt(slot.dataset.idx, 10);
                                            return Number.isFinite(idx) ? idx : -1;
                                        };

                                        proto._dragSetSource = function (idx) {
                                            if (this._dragSourceIdx === idx) return;
                                            if (Number.isFinite(this._dragSourceIdx) && this._slotEls &&
                                                this._slotEls[this._dragSourceIdx]) {
                                                this._slotEls[this._dragSourceIdx].classList.remove('drag-source');
                                            }
                                            this._dragSourceIdx = idx;
                                            if (Number.isFinite(idx) && this._slotEls && this._slotEls[idx]) {
                                                this._slotEls[idx].classList.add('drag-source');
                                            }
                                        };

                                        proto._dragSetTarget = function (idx) {
                                            if (this._dragTargetIdx === idx) return;
                                            if (Number.isFinite(this._dragTargetIdx) && this._slotEls &&
                                                this._slotEls[this._dragTargetIdx]) {
                                                this._slotEls[this._dragTargetIdx].classList.remove('drag-target');
                                            }
                                            this._dragTargetIdx = idx;
                                            if (Number.isFinite(idx) && idx >= 0 && this._slotEls &&
                                                this._slotEls[idx]) {
                                                this._slotEls[idx].classList.add('drag-target');
                                            }
                                        };

                                        proto._dragClear = function () {
                                            this._dragPointerId = null;
                                            this._dragMoved = false;
                                            this._dragStartX = 0;
                                            this._dragStartY = 0;
                                            this._dragStartIdx = -1;

                                            this._dragSetTarget(-1);
                                            this._dragSetSource(-1);
                                        };

                                        // Close 时清理状态
                                        if (typeof proto.close === 'function') {
                                            const _oldClose = proto.close;
                                            proto.close = function () {
                                                this._dragClear && this._dragClear();
                                                return _oldClose.call(this);
                                            };
                                        }

                                        // 绑定额外的 pointermove/up 来完成拖拽交换
                                        if (typeof proto._bind === 'function') {
                                            const _oldBind = proto._bind;
                                            proto._bind = function () {
                                                _oldBind.call(this);
                                                if (this.__dragListenersAdded) return;
                                                this.__dragListenersAdded = true;

                                                const onMove = (e) => {
                                                    if (this._dragPointerId !== e.pointerId) return;
                                                    const dx = e.clientX - this._dragStartX;
                                                    const dy = e.clientY - this._dragStartY;
                                                    if (!this._dragMoved && (dx * dx + dy * dy) > 64) this._dragMoved =
                                                        true;

                                                    const idx = this._slotIndexFromPoint(e.clientX, e.clientY);
                                                    this._dragSetTarget(idx);

                                                    if (this._dragMoved) e.preventDefault();
                                                };

                                                const onUp = (e) => {
                                                    if (this._dragPointerId !== e.pointerId) return;

                                                    const moved = !!this._dragMoved;
                                                    const targetIdx = Number.isFinite(this._dragTargetIdx) ?
                                                        this._dragTargetIdx : -1;
                                                    const startIdx = Number.isFinite(this._dragStartIdx) ?
                                                        this._dragStartIdx : -1;

                                                    this._dragClear();

                                                    // 只有“真正拖动”才触发自动落下；点击不动则沿用原逻辑（继续拿在手上）
                                                    if (moved && this._cursorItem && targetIdx >= 0 && targetIdx !==
                                                        startIdx) {
                                                        this._leftClick(targetIdx);
                                                        this._changed();
                                                    }
                                                };

                                                // 这些监听不会替换原逻辑，只补全拖拽体验
                                                this.overlay.addEventListener('pointermove', onMove, {
                                                    passive: false
                                                });
                                                this.overlay.addEventListener('pointerup', onUp, { passive: true });
                                                this.overlay.addEventListener('pointercancel', onUp, { passive: true });

                                                // 兜底：防止 pointerup 在极端情况下丢失
                                                window.addEventListener('pointerup', onUp, { passive: true });
                                                window.addEventListener('pointercancel', onUp, { passive: true });
                                            };
                                        }

                                        // Slot pointerdown：开始拖拽状态
                                        if (typeof proto._onSlotPointerDown === 'function') {
                                            const _oldDown = proto._onSlotPointerDown;
                                            proto._onSlotPointerDown = function (e) {
                                                const idx = parseInt(e.currentTarget.dataset.idx, 10);
                                                const isLeft = (e.button === 0);

                                                _oldDown.call(this, e);

                                                if (!isLeft) return;
                                                if (!this._cursorItem) return;

                                                this._dragPointerId = e.pointerId;
                                                this._dragStartX = e.clientX;
                                                this._dragStartY = e.clientY;
                                                this._dragStartIdx = idx;
                                                this._dragMoved = false;

                                                this._dragSetSource(idx);
                                                this._dragSetTarget(idx);

                                                // 尝试捕获 pointer，确保移动/抬起事件稳定
                                                try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) { /*
                                                silently ignore */ }
                                            };
                                        }
                                    }
                                }
)();
<!-- ========================= PATCH: batching_idb_pickup_safe_v2 ========================= -->
(() => {
                                    const TU = window.TU || {};
                                    (function () {
                                        const __p = ({
                                            id: 'batching_idb_pickup_safe_v2',
                                            order: 40,
                                            description: "拾取/存档批处理与安全优化（v2）",
                                            apply: () => {
                                                (function () {
                                                    'use strict';

                                                    var TU = window.TU || {};
                                                    var Renderer = TU.Renderer;
                                                    var SaveSystem = TU.SaveSystem;
                                                    var DroppedItem = TU.DroppedItem;
                                                    var DroppedItemManager = TU.DroppedItemManager;

                                                    var CONFIG = TU.CONFIG || window.CONFIG;
                                                    var Utils = TU.Utils || window.Utils;
                                                    var BLOCK = TU.BLOCK || window.BLOCK;

                                                    // 兼容：BLOCK_LIGHT / BLOCK_COLOR 多为 script 顶层 const（不挂在 window），用 typeof 取更稳
                                                    var BL = null;
                                                    try { BL = (typeof BLOCK_LIGHT !== 'undefined') ? BLOCK_LIGHT : (window.BLOCK_LIGHT || TU.BLOCK_LIGHT); } catch (e) { BL = window.BLOCK_LIGHT || TU.BLOCK_LIGHT; }
                                                    var BC = null;
                                                    try { BC = (typeof BLOCK_COLOR !== 'undefined') ? BLOCK_COLOR : (window.BLOCK_COLOR || TU.BLOCK_COLOR); } catch (e2) { BC = window.BLOCK_COLOR || TU.BLOCK_COLOR; }

                                                    // Toast 兼容（同样可能是顶层 const）
                                                    var ToastRef = null;
                                                    try { ToastRef = (typeof Toast !== 'undefined') ? Toast : (TU.Toast || window.Toast); } catch (e3) { ToastRef = TU.Toast || window.Toast; }

                                                    // ───────────────────────── Patch Flags ─────────────────────────
                                                    var FLAGS = window.__TU_PATCH_FLAGS__ = window.__TU_PATCH_FLAGS__ || {};
                                                    try {
                                                        if (FLAGS.disableChunkBatching == null) FLAGS.disableChunkBatching = (localStorage.getItem('TU_DISABLE_CHUNK_BATCHING') === '1');
                                                        if (FLAGS.disableIDBSave == null) FLAGS.disableIDBSave = (localStorage.getItem('TU_DISABLE_IDB_SAVE') === '1');
                                                        if (FLAGS.disablePickupAnim == null) FLAGS.disablePickupAnim = (localStorage.getItem('TU_DISABLE_PICKUP_ANIM') === '1');
                                                    } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }

                                                    // ───────────────────────── IndexedDB Save (robust, async, fallback) ─────────────────────────
                                                    var idb = (function () {
                                                        var DB_NAME = 'tu_terraria_ultra_save_db_v1';
                                                        var STORE = 'kv';
                                                        var dbPromise = null;

                                                        function open() {
                                                            if (FLAGS.disableIDBSave) return Promise.resolve(null);
                                                            if (!('indexedDB' in window)) return Promise.resolve(null);
                                                            if (dbPromise) return dbPromise;

                                                            dbPromise = new Promise(function (resolve) {
                                                                try {
                                                                    var req = indexedDB.open(DB_NAME, 1);
                                                                    req.onupgradeneeded = function () {
                                                                        try {
                                                                            var db = req.result;
                                                                            if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
                                                                        } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }
                                                                    };
                                                                    req.onsuccess = function () { resolve(req.result); };
                                                                    req.onerror = function () { resolve(null); };
                                                                } catch (e) {
                                                                    resolve(null);
                                                                }
                                                            });

                                                            return dbPromise;
                                                        }

                                                        function _tx(db, mode) {
                                                            try { return db.transaction(STORE, mode).objectStore(STORE); } catch (_) { return null; }
                                                        }

                                                        function get(key) {
                                                            return open().then(function (db) {
                                                                if (!db) return null;
                                                                return new Promise(function (resolve) {
                                                                    try {
                                                                        var store = _tx(db, 'readonly');
                                                                        if (!store) return resolve(null);
                                                                        var req = store.get(key);
                                                                        req.onsuccess = function () { resolve(req.result || null); };
                                                                        req.onerror = function () { resolve(null); };
                                                                    } catch (e) {
                                                                        resolve(null);
                                                                    }
                                                                });
                                                            });
                                                        }

                                                        function set(key, value) {
                                                            return open().then(function (db) {
                                                                if (!db) return false;
                                                                return new Promise(function (resolve) {
                                                                    try {
                                                                        var store = _tx(db, 'readwrite');
                                                                        if (!store) return resolve(false);
                                                                        var req = store.put(value, key);
                                                                        req.onsuccess = function () { resolve(true); };
                                                                        req.onerror = function () { resolve(false); };
                                                                    } catch (e) {
                                                                        resolve(false);
                                                                    }
                                                                });
                                                            });
                                                        }

                                                        function del(key) {
                                                            return open().then(function (db) {
                                                                if (!db) return false;
                                                                return new Promise(function (resolve) {
                                                                    try {
                                                                        var store = _tx(db, 'readwrite');
                                                                        if (!store) return resolve(false);
                                                                        var req = store.delete(key);
                                                                        req.onsuccess = function () { resolve(true); };
                                                                        req.onerror = function () { resolve(false); };
                                                                    } catch (e) {
                                                                        resolve(false);
                                                                    }
                                                                });
                                                            });
                                                        }

                                                        return { open: open, get: get, set: set, del: del };
                                                    })();

                                                    function decodeSaveDataLikeLocalStorage(data) {
                                                        try {
                                                            if (!data) return null;
                                                            var obj = data;
                                                            if (typeof obj === 'string') {
                                                                obj = JSON.parse(obj);
                                                            }
                                                            if (!obj || obj.v !== 1) return null;

                                                            // 解码 diffs（支持旧版数组 & 新版 RLE）
                                                            var diff = new Map();
                                                            var diffs = obj.diffs;

                                                            // 旧版：["x_y_id", ...]
                                                            if (Array.isArray(diffs)) {
                                                                for (var i = 0; i < diffs.length; i++) {
                                                                    var s = diffs[i];
                                                                    if (typeof s !== 'string') continue;
                                                                    var parts = s.split('_');
                                                                    if (parts.length !== 3) continue;
                                                                    var x = parseInt(parts[0], 36);
                                                                    var y = parseInt(parts[1], 36);
                                                                    var id = parseInt(parts[2], 36);
                                                                    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(id)) continue;
                                                                    diff.set(x + ',' + y, id);
                                                                }
                                                            }
                                                            // 新版：{ fmt:'rle1', w, data:[ 'r<start>_<len>_<id>', ... ] }
                                                            else if (diffs && typeof diffs === 'object' && diffs.fmt === 'rle1' && Array.isArray(diffs.data)) {
                                                                var w = Number.isFinite(diffs.w) ? (diffs.w | 0) : (Number.isFinite(obj.w) ? (obj.w | 0) : (CONFIG && CONFIG.WORLD_WIDTH ? CONFIG.WORLD_WIDTH : 2400));
                                                                for (var j = 0; j < diffs.data.length; j++) {
                                                                    var token = diffs.data[j];
                                                                    if (typeof token !== 'string') continue;
                                                                    var t = token.charAt(0) === 'r' ? token.slice(1) : token;
                                                                    var ps = t.split('_');
                                                                    if (ps.length !== 3) continue;
                                                                    var start = parseInt(ps[0], 36);
                                                                    var len = parseInt(ps[1], 36);
                                                                    var bid = parseInt(ps[2], 36);
                                                                    if (!Number.isFinite(start) || !Number.isFinite(len) || !Number.isFinite(bid)) continue;
                                                                    if (len <= 0) continue;

                                                                    var maxLen = len;
                                                                    // 粗略防护：避免极端 token 导致卡死
                                                                    if (maxLen > 500000) maxLen = 500000;

                                                                    for (var k = 0; k < maxLen; k++) {
                                                                        var idx = start + k;
                                                                        var xx = idx % w;
                                                                        var yy = (idx / w) | 0;
                                                                        diff.set(xx + ',' + yy, bid);
                                                                    }
                                                                }
                                                            }

                                                            obj._diffMap = diff;
                                                            return obj;
                                                        } catch (e) {
                                                            return null;
                                                        }
                                                    }

                                                    if (SaveSystem && !SaveSystem.__idbPatchV2Installed) {
                                                        SaveSystem.__idbPatchV2Installed = true;

                                                        // 1) clear：同时清理 localStorage + IndexedDB
                                                        var _oldClear = SaveSystem.clear;
                                                        SaveSystem.clear = function () {
                                                            try { _oldClear && _oldClear.call(SaveSystem); } catch (_) {
                                                                try { localStorage.removeItem(SaveSystem.KEY); } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }
                                                            }
                                                            try { idb.del(SaveSystem.KEY); } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }
                                                        };

                                                        // 2) promptStartIfNeeded：如果 localStorage 没有但 IDB 有，也能提示继续
                                                        var _oldPrompt = SaveSystem.promptStartIfNeeded;
                                                        SaveSystem.promptStartIfNeeded = async function () {
                                                            try {
                                                                var hasLS = false;
                                                                try { hasLS = !!localStorage.getItem(SaveSystem.KEY); } catch (_) { hasLS = false; }

                                                                var hasIDB = false;
                                                                if (!hasLS && !FLAGS.disableIDBSave) {
                                                                    try { hasIDB = !!(await idb.get(SaveSystem.KEY)); } catch (_) { hasIDB = false; }
                                                                }

                                                                if (!hasLS && !hasIDB) return { mode: 'new', save: null };

                                                                var overlay = document.getElementById('save-prompt-overlay');
                                                                var btnC = document.getElementById('save-prompt-continue');
                                                                var btnN = document.getElementById('save-prompt-new');
                                                                var btnX = document.getElementById('save-prompt-close');

                                                                if (!overlay || !btnC || !btnN) return { mode: 'new', save: null };

                                                                return await new Promise(function (resolve) {
                                                                    var resolved = false;

                                                                    var cleanup = function () {
                                                                        overlay.classList.remove('show');
                                                                        overlay.setAttribute('aria-hidden', 'true');
                                                                        btnC.removeEventListener('click', onC);
                                                                        btnN.removeEventListener('click', onN);
                                                                        if (btnX) btnX.removeEventListener('click', onX);
                                                                    };

                                                                    var done = function (mode) {
                                                                        if (resolved) return;
                                                                        resolved = true;
                                                                        cleanup();

                                                                        if (mode !== 'continue') {
                                                                            resolve({ mode: mode, save: null });
                                                                            return;
                                                                        }

                                                                        // 继续：优先 localStorage，失败再读 IDB
                                                                        (async function () {
                                                                            var save = null;
                                                                            try { save = SaveSystem.load ? SaveSystem.load() : null; } catch (_) { save = null; }
                                                                            if (!save && !FLAGS.disableIDBSave) {
                                                                                try {
                                                                                    var raw = await idb.get(SaveSystem.KEY);
                                                                                    save = decodeSaveDataLikeLocalStorage(raw);
                                                                                } catch (_) { save = null; }
                                                                            }
                                                                            resolve({ mode: 'continue', save: save });
                                                                        })();
                                                                    };

                                                                    var onC = function () { done('continue'); };
                                                                    var onN = function () { done('new'); };
                                                                    var onX = function () { done('new'); };

                                                                    overlay.classList.add('show');
                                                                    overlay.setAttribute('aria-hidden', 'false');
                                                                    btnC.addEventListener('click', onC);
                                                                    btnN.addEventListener('click', onN);
                                                                    if (btnX) btnX.addEventListener('click', onX);
                                                                });
                                                            } catch (e) {
                                                                // 兜底：回退到旧实现
                                                                try {
                                                                    return _oldPrompt ? await _oldPrompt.call(SaveSystem) : { mode: 'new', save: null };
                                                                } catch (_) {
                                                                    return { mode: 'new', save: null };
                                                                }
                                                            }
                                                        };

                                                        // 3) save：localStorage 写入 + IDB 备份；localStorage 爆 quota 时自动切到 IDB 不影响继续玩
                                                        if (SaveSystem.prototype && typeof SaveSystem.prototype.save === 'function') {
                                                            var _oldSave = SaveSystem.prototype.save;

                                                            SaveSystem.prototype.save = function (reason) {
                                                                // 尽量复用原逻辑；但为了拿到 payload，这里做一次“轻度复制”以保证 IDB 一定能写到
                                                                if (reason === undefined) reason = 'manual';
                                                                if (this._disabled) return;

                                                                var g = this.game;
                                                                if (!g || !g.world || !g.player) return;

                                                                // diff 太大时：停用自动保存，但允许手动保存（尤其是 IDB）
                                                                if (this.diff && this.diff.size > 50000) {
                                                                    if (reason === 'autosave') {
                                                                        if (!this._autosaveDisabled) {
                                                                            this._autosaveDisabled = true;
                                                                            if (ToastRef && ToastRef.show) ToastRef.show('⚠️ 改动过多：自动保存已停用（可手动保存/清理存档）', 2800);
                                                                        }
                                                                        return;
                                                                    }
                                                                }

                                                                var payload = {
                                                                    v: 1,
                                                                    ts: Date.now(),
                                                                    seed: g.seed || this.seed || Date.now(),
                                                                    timeOfDay: g.timeOfDay || 0.35,
                                                                    player: {
                                                                        x: g.player.x, y: g.player.y,
                                                                        health: g.player.health, mana: g.player.mana,
                                                                        inventory: g.player.inventory,
                                                                        selectedSlot: g.player.selectedSlot
                                                                    },
                                                                    w: g.world.w, h: g.world.h,
                                                                    diffs: SaveSystem._encodeDiff ? SaveSystem._encodeDiff(this.diff, g.world.w) : { fmt: 'rle1', w: g.world.w, data: [] }
                                                                };

                                                                var lsOk = false;
                                                                // localStorage 写入（如果此前已确认 quota 不够，可跳过避免每次 throw）
                                                                if (!this._lsFailed) {
                                                                    try {
                                                                        localStorage.setItem(SaveSystem.KEY, JSON.stringify(payload));
                                                                        lsOk = true;
                                                                    } catch (e) {
                                                                        this._lsFailed = true;
                                                                        lsOk = false;
                                                                    }
                                                                }

                                                                // IDB 备份（异步，不阻塞帧）
                                                                if (!FLAGS.disableIDBSave) {
                                                                    try {
                                                                        idb.set(SaveSystem.KEY, payload).then(function (ok) {
                                                                            if (!ok) return;
                                                                            // 若 localStorage 失败，则提示“已保存(IDB)”，避免用户以为没存上
                                                                            if (!lsOk && ToastRef && ToastRef.show) {
                                                                                if (reason === 'manual') ToastRef.show('💾 已保存（IndexedDB）');
                                                                                if (reason === 'autosave') ToastRef.show('✅ 自动保存（IndexedDB）', 1100);
                                                                            }
                                                                        }).catch(_ => { /* silently ignore */ });
                                                                    } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }
                                                                }

                                                                // Toast：保持原体验（localStorage 成功时才显示，避免重复）
                                                                if (lsOk) {
                                                                    try {
                                                                        if (ToastRef && ToastRef.show) {
                                                                            if (reason === 'manual') ToastRef.show('💾 已保存');
                                                                            if (reason === 'autosave') ToastRef.show('✅ 自动保存', 1100);
                                                                        }
                                                                    } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }
                                                                } else {
                                                                    // 两种存储都不可用时，才彻底禁用
                                                                    if (FLAGS.disableIDBSave) {
                                                                        this._disabled = true;
                                                                        if (ToastRef && ToastRef.show) ToastRef.show('⚠️ 存档失败：空间不足，已停用自动保存', 2600);
                                                                    }
                                                                }
                                                            };

                                                            // tickAutosave：尊重 _autosaveDisabled
                                                            if (typeof SaveSystem.prototype.tickAutosave === 'function') {
                                                                var _oldTick = SaveSystem.prototype.tickAutosave;
                                                                SaveSystem.prototype.tickAutosave = function (dt) {
                                                                    if (this._autosaveDisabled) return;
                                                                    return _oldTick.call(this, dt);
                                                                };
                                                            }
                                                        }
                                                    }

                                                    // ───────────────────────── Chunk Batching (safe v2) ─────────────────────────
                                                    if (Renderer && CONFIG && Utils && BLOCK && BL && !Renderer.prototype.__chunkBatchSafeV2Installed) {
                                                        Renderer.prototype.__chunkBatchSafeV2Installed = true;
                                                        // 配置
                                                        Renderer.prototype.__cb2_cfg = Renderer.prototype.__cb2_cfg || { tiles: 16, maxHigh: 180, maxLow: 90 };

                                                        function _cb2_key(cx, cy) { return cx + ',' + cy; }

                                                        function _cb2_buildDarkLUT(levels, nightBonus) {
                                                            var lut = new Float32Array(256);
                                                            for (var i = 0; i < 256; i++) {
                                                                var darkness = 1 - (i / levels);
                                                                var totalDark = darkness * 0.6 + nightBonus;
                                                                if (totalDark > 0.88) totalDark = 0.88;
                                                                lut[i] = (totalDark > 0.05) ? totalDark : 0;
                                                            }
                                                            return lut;
                                                        }

                                                        Renderer.prototype.__cb2_ensureCache = function (world) {
                                                            if (!this.__cb2_chunkMap || this.__cb2_chunkWorld !== world) {
                                                                this.__cb2_chunkWorld = world;
                                                                this.__cb2_chunkMap = new Map();
                                                                this.__cb2_chunkFrame = 0;
                                                            }
                                                            if (!this.__cb2_chunkFrame) this.__cb2_chunkFrame = 0;
                                                        };

                                                        Renderer.prototype.invalidateAllChunks = function () {
                                                            if (!this.__cb2_chunkMap) return;
                                                            this.__cb2_chunkMap.forEach(function (e) { e.dirty = true; });
                                                        };

                                                        Renderer.prototype.invalidateTile = function (tx, ty) {
                                                            if (!this.__cb2_chunkMap) return;
                                                            var cfg = this.__cb2_cfg || { tiles: 16 };
                                                            var cts = (cfg.tiles | 0) || 16;
                                                            var cx = (tx / cts) | 0;
                                                            var cy = (ty / cts) | 0;
                                                            var key = _cb2_key(cx, cy);
                                                            var e = this.__cb2_chunkMap.get(key);
                                                            if (e) e.dirty = true;
                                                        };

                                                        Renderer.prototype.__cb2_evictIfNeeded = function () {
                                                            var map = this.__cb2_chunkMap;
                                                            if (!map) return;

                                                            var cfg = this.__cb2_cfg || {};
                                                            var max = (this.lowPower ? (cfg.maxLow || 90) : (cfg.maxHigh || 180)) | 0;
                                                            if (map.size <= max) return;

                                                            // 简单 LRU：移除 lastUsed 最小的若干个
                                                            var arr = Array.from(map.values());
                                                            arr.sort(function (a, b) { return (a.lastUsed || 0) - (b.lastUsed || 0); });
                                                            var removeN = Math.min(arr.length, map.size - max);
                                                            for (var i = 0; i < removeN; i++) {
                                                                map.delete(arr[i].key);
                                                            }
                                                        };

                                                        Renderer.prototype.__cb2_rebuildChunk = function (entry, world) {
                                                            var cfg = this.__cb2_cfg || {};
                                                            var cts = (cfg.tiles | 0) || 16;
                                                            var ts = CONFIG.TILE_SIZE;

                                                            var startX = entry.cx * cts;
                                                            var startY = entry.cy * cts;
                                                            var endX = Math.min(world.w, startX + cts);
                                                            var endY = Math.min(world.h, startY + cts);

                                                            var ctx = entry.ctx;
                                                            ctx.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
                                                            ctx.imageSmoothingEnabled = false;

                                                            var tiles = world.tiles;
                                                            var texGen = this.textures;

                                                            for (var x = startX; x < endX; x++) {
                                                                var colTiles = tiles[x];
                                                                var dx = (x - startX) * ts;
                                                                for (var y = startY; y < endY; y++) {
                                                                    var id = colTiles[y];
                                                                    if (id === BLOCK.AIR) continue;

                                                                    // 为了保证“发光方块”外观 100% 与原实现一致：glow 块不烘焙进 chunk，交给后续逐 tile 绘制
                                                                    if (BL && BL[id] > 5) continue;

                                                                    var tex = texGen.get(id);
                                                                    if (tex) ctx.drawImage(tex, dx, (y - startY) * ts);
                                                                }
                                                            }

                                                            entry.dirty = false;
                                                        };

                                                        Renderer.prototype.__cb2_getEntry = function (world, cx, cy) {
                                                            this.__cb2_ensureCache(world);

                                                            var cfg = this.__cb2_cfg || {};
                                                            var cts = (cfg.tiles | 0) || 16;

                                                            // 世界边界外不建条目
                                                            if (cx < 0 || cy < 0) return null;
                                                            if (cx * cts >= world.w || cy * cts >= world.h) return null;

                                                            var map = this.__cb2_chunkMap;
                                                            var key = _cb2_key(cx, cy);
                                                            var entry = map.get(key);
                                                            if (!entry) {
                                                                var size = cts * CONFIG.TILE_SIZE;

                                                                var canvas = document.createElement('canvas');
                                                                canvas.width = size;
                                                                canvas.height = size;

                                                                var cctx = canvas.getContext('2d', { alpha: true });
                                                                if (!cctx) return null;

                                                                cctx.imageSmoothingEnabled = false;

                                                                entry = {
                                                                    key: key,
                                                                    cx: cx,
                                                                    cy: cy,
                                                                    canvas: canvas,
                                                                    ctx: cctx,
                                                                    dirty: true,
                                                                    lastUsed: 0
                                                                };
                                                                map.set(key, entry);

                                                                this.__cb2_evictIfNeeded();
                                                            }

                                                            this.__cb2_chunkFrame = (this.__cb2_chunkFrame + 1) | 0;
                                                            entry.lastUsed = this.__cb2_chunkFrame;

                                                            if (entry.dirty) this.__cb2_rebuildChunk(entry, world);
                                                            return entry;
                                                        };

                                                        // 用 chunk batching 包装 renderWorld：保持原视觉（暗角/发光/遮罩）完全一致
                                                        Renderer.prototype.renderWorld = function (world, cam, time) {
                                                            // Chunk batching only: no legacy fallback path.
                                                            if (!world || !world.tiles || !world.light || !this.textures || !BL || !Utils || !CONFIG) return;

                                                            try {
                                                                var ctx = this.ctx;
                                                                var ts = CONFIG.TILE_SIZE;

                                                                var startX = Math.floor(cam.x / ts) - 1;
                                                                var startY = Math.floor(cam.y / ts) - 1;
                                                                var endX = startX + Math.ceil(this.w / ts) + 2;
                                                                var endY = startY + Math.ceil(this.h / ts) + 2;

                                                                if (startX < 0) startX = 0;
                                                                if (startY < 0) startY = 0;
                                                                if (endX >= world.w) endX = world.w - 1;
                                                                if (endY >= world.h) endY = world.h - 1;

                                                                var tiles = world.tiles;
                                                                var light = world.light;

                                                                var camCeilX = Math.ceil(cam.x);
                                                                var camCeilY = Math.ceil(cam.y);

                                                                // 复用/重建 LUT（与原 renderWorld 公式一致） + 天气联动（BLOCK_LIGHT_LUT）
                                                                var night = Utils.nightFactor(time);
                                                                var qNight = Math.round(night * 100) / 100;
                                                                var levels = CONFIG.LIGHT_LEVELS;

                                                                // 天气联动参数（由 Game._updateWeather 写入）
                                                                var wf = window.TU_WEATHER_FX || null;
                                                                var wType = (wf && wf.type) ? wf.type : 'clear';
                                                                var wGloom = (wf && typeof wf.gloom === 'number') ? wf.gloom : 0;
                                                                var wFlash = (wf && typeof wf.lightning === 'number') ? wf.lightning : 0;
                                                                if (wGloom < 0) wGloom = 0;
                                                                if (wGloom > 1) wGloom = 1;
                                                                if (wFlash < 0) wFlash = 0;
                                                                if (wFlash > 1) wFlash = 1;
                                                                var wKey = wType + ':' + ((wGloom * 100) | 0) + ':' + ((wFlash * 100) | 0) + ':' + qNight + ':' + levels;

                                                                if (!this._darkAlphaLUTDay || this._darkAlphaLUTLevels !== levels) {
                                                                    this._darkAlphaLUTLevels = levels;
                                                                    this._darkAlphaLUTDay = _cb2_buildDarkLUT(levels, 0);
                                                                    this._darkAlphaLUTNight = _cb2_buildDarkLUT(levels, 0.2);
                                                                }
                                                                var lut = this._darkAlphaLUTBlend;
                                                                if (!lut || this._darkAlphaLUTBlendWeatherKey !== wKey || this._darkAlphaLUTBlendNight !== qNight || this._darkAlphaLUTBlendLevels !== levels) {
                                                                    lut = this._darkAlphaLUTBlend || (this._darkAlphaLUTBlend = new Float32Array(256));
                                                                    var dayL = this._darkAlphaLUTDay;
                                                                    var nightL = this._darkAlphaLUTNight;
                                                                    var lv = levels || 1;
                                                                    var gloom = wGloom;
                                                                    var flash = wFlash;
                                                                    var th = 0.05 - gloom * 0.02;
                                                                    if (th < 0.02) th = 0.02;

                                                                    for (var i = 0; i < 256; i++) {
                                                                        var v = dayL[i] + (nightL[i] - dayL[i]) * qNight;

                                                                        // gloom：让暗部更“压抑”，并在强天气下略微压亮部
                                                                        if (gloom > 0.001) {
                                                                            var light01 = i / lv;
                                                                            if (light01 < 0) light01 = 0;
                                                                            if (light01 > 1) light01 = 1;
                                                                            var sh = 1 - light01;
                                                                            v += gloom * (0.08 + 0.22 * sh);
                                                                            v *= (1 + gloom * 0.18);
                                                                        }

                                                                        // lightning flash：短促减弱暗角（模拟闪电照亮）
                                                                        if (flash > 0.001) {
                                                                            v *= (1 - flash * 0.75);
                                                                            v -= flash * 0.08;
                                                                        }

                                                                        if (v > 0.92) v = 0.92;
                                                                        if (v < th) v = 0;
                                                                        lut[i] = v;
                                                                    }
                                                                    this._darkAlphaLUTBlendNight = qNight;
                                                                    this._darkAlphaLUTBlendLevels = levels;
                                                                    this._darkAlphaLUTBlendWeatherKey = wKey;
                                                                }

                                                                // 暴露到全局：便于在 Renderer 之外做联动/调试
                                                                window.BLOCK_LIGHT_LUT = lut;

                                                                // 重置关键状态（避免其它渲染残留影响 chunk draw）
                                                                ctx.globalCompositeOperation = 'source-over';
                                                                ctx.globalAlpha = 1;
                                                                ctx.shadowBlur = 0;

                                                                // 1) 画 chunk（非发光方块）
                                                                var cfg = this.__cb2_cfg || { tiles: 16 };
                                                                var cts = (cfg.tiles | 0) || 16;

                                                                var cStartX = (startX / cts) | 0;
                                                                var cStartY = (startY / cts) | 0;
                                                                var cEndX = (endX / cts) | 0;
                                                                var cEndY = (endY / cts) | 0;

                                                                for (var cy = cStartY; cy <= cEndY; cy++) {
                                                                    for (var cx = cStartX; cx <= cEndX; cx++) {
                                                                        var e = this.__cb2_getEntry(world, cx, cy);
                                                                        if (!e) continue;
                                                                        ctx.drawImage(e.canvas, cx * cts * ts - camCeilX, cy * cts * ts - camCeilY);
                                                                    }
                                                                }

                                                                // 2) 逐 tile：只补画“发光方块” + 画暗角遮罩（保持和原 renderWorld 一样）
                                                                ctx.globalAlpha = 1;
                                                                ctx.fillStyle = (wf && wf.shadowColor) ? wf.shadowColor : 'rgb(10,5,20)';

                                                                for (var x = startX; x <= endX; x++) {
                                                                    var colTiles = tiles[x];
                                                                    var colLight = light[x];
                                                                    for (var y = startY; y <= endY; y++) {
                                                                        var block = colTiles[y];
                                                                        if (block === BLOCK.AIR) continue;

                                                                        var px = x * ts - camCeilX;
                                                                        var py = y * ts - camCeilY;

                                                                        // 发光方块：按原逻辑绘制（shadowBlur）
                                                                        var bl = BL[block] | 0;
                                                                        if (bl > 5) {
                                                                            var tex = this.textures.get(block);
                                                                            if (this.enableGlow && tex) {
                                                                                ctx.save();
                                                                                ctx.shadowColor = (BC && BC[block]) ? BC[block] : '#fff';
                                                                                ctx.shadowBlur = bl * 2;
                                                                                ctx.drawImage(tex, px, py);
                                                                                ctx.restore();
                                                                            } else if (tex) {
                                                                                ctx.drawImage(tex, px, py);
                                                                            }
                                                                        }

                                                                        var a = lut[colLight[y]];
                                                                        if (a) {
                                                                            ctx.globalAlpha = a;
                                                                            ctx.fillRect(px, py, ts, ts);
                                                                            ctx.globalAlpha = 1;
                                                                        }
                                                                    }
                                                                }

                                                                ctx.globalAlpha = 1;
                                                            } catch (e) {
                                                                // 一旦异常：永久降级回原 renderWorld，避免“渲染出问题但还能玩”的体验
                                                                this.__disableChunkBatching = true;
                                                                try { console.warn('[chunkBatchSafeV2] disabled:', e); } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }
                                                                return orig && orig.call(this, world, cam, time);
                                                            }
                                                        };

                                                        // 与 tile 改动联动：markTile 时让 chunk 失效（更稳）
                                                        if (SaveSystem && SaveSystem.prototype && typeof SaveSystem.prototype.markTile === 'function') {
                                                            if (!SaveSystem.prototype.__cb2_markTileWrapped) {
                                                                SaveSystem.prototype.__cb2_markTileWrapped = true;
                                                                var _oldMarkTile = SaveSystem.prototype.markTile;
                                                                SaveSystem.prototype.markTile = function (x, y, newId) {
                                                                    _oldMarkTile.call(this, x, y, newId);
                                                                    try {
                                                                        var r = this.game && this.game.renderer;
                                                                        if (r && typeof r.invalidateTile === 'function') r.invalidateTile(x, y);
                                                                    } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }
                                                                };
                                                            }
                                                        }

                                                        // 读档后：整体失效一次（避免 chunk 里残留旧世界）
                                                        if (SaveSystem && SaveSystem.prototype && typeof SaveSystem.prototype.importLoaded === 'function') {
                                                            if (!SaveSystem.prototype.__cb2_importWrapped) {
                                                                SaveSystem.prototype.__cb2_importWrapped = true;
                                                                var _oldImportLoaded = SaveSystem.prototype.importLoaded;
                                                                SaveSystem.prototype.importLoaded = function (save) {
                                                                    _oldImportLoaded.call(this, save);
                                                                    try {
                                                                        var r = this.game && this.game.renderer;
                                                                        if (r && typeof r.invalidateAllChunks === 'function') r.invalidateAllChunks();
                                                                    } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }
                                                                };
                                                            }
                                                        }
                                                    }

                                                    // ───────────────────────── Pickup Animation (safe v2) ─────────────────────────
                                                    if (!FLAGS.disablePickupAnim && DroppedItem && DroppedItem.prototype && DroppedItemManager && DroppedItemManager.prototype) {
                                                        if (!DroppedItem.prototype.__pickupAnimSafeV2Installed) {
                                                            DroppedItem.prototype.__pickupAnimSafeV2Installed = true;

                                                            // 开始拾取动画
                                                            DroppedItem.prototype.startPickup = function (player) {
                                                                if (this._pickup) return;
                                                                this._pickup = {
                                                                    t: 0,
                                                                    dur: 240, // ms
                                                                    sx: this.x,
                                                                    sy: this.y,
                                                                    phase: Math.random() * Math.PI * 2
                                                                };
                                                                // 动画期间不受物理/磁吸干扰
                                                                this.vx = 0;
                                                                this.vy = 0;
                                                                this.rotation = 0;
                                                                this.grounded = false;
                                                            };

                                                            // 拾取动画期间不再重复触发拾取
                                                            if (typeof DroppedItem.prototype.canPickup === 'function') {
                                                                var _oldCanPickup = DroppedItem.prototype.canPickup;
                                                                DroppedItem.prototype.canPickup = function (player) {
                                                                    if (this._pickup) return false;
                                                                    return _oldCanPickup.call(this, player);
                                                                };
                                                            }

                                                            // easeOutBack
                                                            function easeOutBack(x) {
                                                                var c1 = 1.70158;
                                                                var c3 = c1 + 1;
                                                                return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
                                                            }

                                                            // update：优先处理 pickup 动画
                                                            if (typeof DroppedItem.prototype.update === 'function') {
                                                                var _oldUpdate = DroppedItem.prototype.update;
                                                                DroppedItem.prototype.update = function (world, player, dt) {
                                                                    if (this._pickup && player) {
                                                                        var p = this._pickup;
                                                                        p.t += dt;

                                                                        var tt = p.t / p.dur;
                                                                        if (tt < 0) tt = 0;
                                                                        if (tt > 1) tt = 1;

                                                                        var e = easeOutBack(tt);

                                                                        var tx = (typeof player.cx === 'function') ? (player.cx() - this.w / 2) : (player.x - this.w / 2);
                                                                        var ty = (typeof player.cy === 'function') ? (player.cy() - this.h / 2) : (player.y - this.h / 2);

                                                                        var r = (1 - tt) * 18;
                                                                        var ang = p.phase + tt * Math.PI * 2.4;
                                                                        var ox = Math.cos(ang) * r;
                                                                        var oy = Math.sin(ang) * r * 0.6;

                                                                        this.x = p.sx + (tx - p.sx) * e + ox;
                                                                        this.y = p.sy + (ty - p.sy) * e + oy;

                                                                        this.rotation = tt * 0.6;

                                                                        this._pickupAlpha = 1 - tt;
                                                                        this._pickupScale = 1 - tt * 0.55;

                                                                        if (tt >= 1) return false;
                                                                        return true;
                                                                    }

                                                                    return _oldUpdate.call(this, world, player, dt);
                                                                };
                                                            }
                                                        }

                                                        if (!DroppedItemManager.prototype.__pickupAnimSafeV2MgrInstalled) {
                                                            DroppedItemManager.prototype.__pickupAnimSafeV2MgrInstalled = true;

                                                            // update：拾取时先触发 callback，再播放动画，动画结束后自然回收
                                                            if (typeof DroppedItemManager.prototype.update === 'function') {
                                                                var _oldMgrUpdate = DroppedItemManager.prototype.update;
                                                                DroppedItemManager.prototype.update = function (world, player, dt, addToInventoryCallback) {
                                                                    // 反向遍历，删除只做“置空”，保持原来的 _start/_holes 压缩策略
                                                                    for (var i = this.items.length - 1; i >= this._start; i--) {
                                                                        var item = this.items[i];
                                                                        if (!item) continue;

                                                                        var alive = item.update(world, player, dt);
                                                                        if (!alive) {
                                                                            this._release(item);
                                                                            this.items[i] = null;
                                                                            this._holes++;
                                                                            continue;
                                                                        }

                                                                        // 检测拾取（动画期间 canPickup 会返回 false）
                                                                        if (item.canPickup && item.canPickup(player)) {
                                                                            var picked = true;
                                                                            try { picked = addToInventoryCallback ? addToInventoryCallback(item.blockId, item.count) : true; } catch (_) { picked = true; }
                                                                            if (picked) {
                                                                                if (typeof item.startPickup === 'function') {
                                                                                    item.startPickup(player);
                                                                                } else {
                                                                                    // 兜底：没有动画函数就直接移除
                                                                                    this._release(item);
                                                                                    this.items[i] = null;
                                                                                    this._holes++;
                                                                                }
                                                                            }
                                                                        }
                                                                    }

                                                                    // 推进头指针（跳过前面的空洞）
                                                                    while (this._start < this.items.length && !this.items[this._start]) {
                                                                        this._start++;
                                                                        this._holes = Math.max(0, this._holes - 1);
                                                                    }

                                                                    // 需要时压缩，避免空洞过多导致遍历成本上升
                                                                    this._maybeCompact(false);
                                                                };
                                                            }

                                                            // render：拾取动画期间应用缩放/透明度，同时保留原“快消失闪烁 + 数量显示 + 发光”
                                                            if (typeof DroppedItemManager.prototype.render === 'function') {
                                                                var _oldMgrRender = DroppedItemManager.prototype.render;
                                                                DroppedItemManager.prototype.render = function (ctx, cam, textures, timeOfDay) {
                                                                    // 复制原渲染主干，增加 _pickupAlpha/_pickupScale
                                                                    var ts = CONFIG.TILE_SIZE;
                                                                    var now = (performance && performance.now) ? performance.now() : Date.now();
                                                                    var blinkPhase = Math.floor(now / 200) % 2;

                                                                    for (var i = this._start; i < this.items.length; i++) {