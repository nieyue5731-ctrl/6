class GameSettings {
            static KEY = 'terraria_ultra_settings_v1';
            static defaults() {
                const prefersReducedMotion = (() => {
                    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
                })();
                return {
                    // 画质
                    dprCap: 2,
                    particles: true,
                    ambient: true,
                    bgMountains: true,
                    minimap: true,

                    // 后期画面增强：0 关 / 1 轻量 / 2 极致
                    postFxMode: 2,
                    // 触控与体验
                    aimAssist: true,
                    vibration: true,
                    cameraSmooth: 0.08,   // 0.03~0.18（越大越顺滑但更慢跟）
                    lookAhead: 1.0,       // 0~1.5（镜头前瞻强度）
                    placeIntervalMs: 80,  // 连续放置节流（ms）

                    // UI
                    joystickSize: 140,
                    // 摇杆：死区 + 灵敏度曲线（移动端更稳定更跟手）
                    joystickDeadzone: 0.14,
                    joystickCurve: 2.2,
                    buttonSize: 70,
                    showFps: false,

                    // 音频与无障碍
                    sfxVolume: 0.35,
                    reducedMotion: prefersReducedMotion,

                    // 性能调度
                    autoQuality: true,

                    // 存档
                    autosaveMs: 30000,
                };
            }
            static sanitize(o) {
                const d = GameSettings.defaults();
                
                // 防御性：防止原型污染
                const forbiddenKeys = ['__proto__', 'constructor', 'prototype'];
                const safeObj = {};
                if (o && typeof o === 'object') {
                    for (const key of Object.keys(o)) {
                        if (forbiddenKeys.includes(key)) {
                            console.warn('[GameSettings] Forbidden key detected:', key);
                            continue;
                        }
                        safeObj[key] = o[key];
                    }
                }
                
                const s = Object.assign({}, d, safeObj);
                
                // 增强的数值验证器
                const num = (v, min, max, fallback) => {
                    const n = Number(v);
                    if (Number.isNaN(n) || !Number.isFinite(n)) return fallback;
                    return Math.max(min, Math.min(max, n));
                };
                
                s.dprCap = num(s.dprCap, 1, 2, d.dprCap);
                s.postFxMode = num(s.postFxMode, 0, 2, d.postFxMode);
                s.joystickSize = num(s.joystickSize, 110, 200, d.joystickSize);
                s.joystickDeadzone = num(s.joystickDeadzone, 0, 0.35, d.joystickDeadzone);
                s.joystickCurve = num(s.joystickCurve, 1, 4, d.joystickCurve);
                s.buttonSize = num(s.buttonSize, 52, 100, d.buttonSize);
                s.sfxVolume = num(s.sfxVolume, 0, 1, d.sfxVolume);
                s.autosaveMs = num(s.autosaveMs, 10000, 120000, d.autosaveMs);
                s.cameraSmooth = num(s.cameraSmooth, 0.03, 0.18, d.cameraSmooth);
                s.lookAhead = num(s.lookAhead, 0, 1.5, d.lookAhead);
                s.placeIntervalMs = num(s.placeIntervalMs, 40, 200, d.placeIntervalMs);

                s.aimAssist = !!s.aimAssist;
                s.vibration = !!s.vibration;
                s.showFps = !!s.showFps;
                s.autoQuality = (s.autoQuality === undefined) ? d.autoQuality : !!s.autoQuality;

                s.particles = !!s.particles;
                s.ambient = !!s.ambient;
                s.bgMountains = (s.bgMountains === undefined) ? d.bgMountains : !!s.bgMountains;
                s.minimap = !!s.minimap;
                s.reducedMotion = !!s.reducedMotion;
                return s;
            }
            static load() {
                try {
                    const raw = localStorage.getItem(GameSettings.KEY);
                    if (!raw) return GameSettings.defaults();
                    
                    // 检查数据大小
                    if (raw.length > 100 * 1024) { // 100KB限制
                        console.warn('[GameSettings] Settings data too large');
                        return GameSettings.defaults();
                    }
                    
                    const parsed = JSON.parse(raw);
                    return GameSettings.sanitize(parsed);
                } catch (e) {
                    console.error('[GameSettings] Load error:', e);
                    return GameSettings.defaults();
                }
            }
            
            static save(settings) {
                try {
                    const sanitized = GameSettings.sanitize(settings);
                    const serialized = JSON.stringify(sanitized);
                    
                    // 检查序列化后的大小
                    if (serialized.length > 100 * 1024) {
                        console.warn('[GameSettings] Settings too large to save');
                        return false;
                    }
                    
                    localStorage.setItem(GameSettings.KEY, serialized);
                    return true;
                } catch (e) {
                    console.error('[GameSettings] Save error:', e);
                    return false;
                }
            }
            
            static applyToDocument(settings) {
                const s = GameSettings.sanitize(settings);
                const root = document.documentElement;
                
                // 安全的CSS值设置
                const safeCSS = (value, unit = 'px') => {
                    const num = Number(value);
                    if (Number.isNaN(num) || !Number.isFinite(num)) return null;
                    const clamped = Math.max(0, Math.min(10000, num));
                    return `${clamped}${unit}`;
                };
                };
                
                const joySize = safeCSS(s.joystickSize);
                if (joySize) root.style.setProperty('--joy-size', joySize);
                
                const btnSize = safeCSS(s.buttonSize);
                if (btnSize) root.style.setProperty('--btn-size', btnSize);
                
                root.classList.toggle('reduced-motion', !!s.reducedMotion);

                const minimap = document.getElementById('minimap');
                if (minimap) minimap.style.display = s.minimap ? '' : 'none';

                const ambient = document.getElementById('ambient-particles');
                if (ambient) ambient.style.display = s.ambient ? '' : 'none';

                const fpsEl = document.getElementById('fps');
                if (fpsEl) fpsEl.style.display = s.showFps ? '' : 'none';

                // 便于 Renderer 读到
                window.GAME_SETTINGS = s;
                return s;
            }
        }

        // ───────────────────────── Exports ─────────────────────────
        window.TU = window.TU || {};
        Object.assign(window.TU, { GameSettings });
<!-- ========================= SECTION: UI ========================= -->

    <!-- ========================= MODULE: ui/toast ========================= -->
class Toast {
            static el() { return document.getElementById('toast-container'); }
            static show(msg, ms = 1600) {
                const host = Toast.el();
                if (!host) return;
                const t = document.createElement('div');
                t.className = 'toast';
                t.textContent = msg;
                host.appendChild(t);
                requestAnimationFrame(() => t.classList.add('show'));
                setTimeout(() => {
                    t.classList.remove('show');
                    setTimeout(() => t.remove(), 220);
                }, ms);
            }
        }

        // ───────────────────────── Exports ─────────────────────────
        window.TU = window.TU || {};
        Object.assign(window.TU, { Toast });
<!-- ========================= SECTION: Core Systems ========================= -->

    <!-- ========================= MODULE: systems/fullscreen_manager ========================= -->
(() => {
            'use strict';

            class FullscreenManager {
                static supported() {
                    const de = document.documentElement;
                    return !!(de && de.requestFullscreen && document.exitFullscreen);
                }

                static async request() {
                    const doc = document;
                    if (!doc.documentElement || !doc.documentElement.requestFullscreen) return false;
                    await doc.documentElement.requestFullscreen();
                    // 尝试锁定横屏（失败不影响）
                    try {
                        if (screen.orientation && screen.orientation.lock) {
                            await screen.orientation.lock('landscape');
                        }
                    } catch { }
                    return true;
                }

                static async exit() {
                    const doc = document;
                    if (!doc.exitFullscreen) return false;
                    await doc.exitFullscreen();
                    return true;
                }

                static _toast(msg, ms = 1000) {
                    try {
                        const toast = window.TU && window.TU.Toast;
                        if (toast && typeof toast.show === 'function') {
                            toast.show(msg, ms);
                            return;
                        }
                    } catch { }
                    // fallback
                    console.log(msg);
                }

                static async toggle() {
                    try {
                        const doc = document;
                        if (!FullscreenManager.supported()) {
                            FullscreenManager._toast('⚠️ 设备不支持全屏', 1200);
                            return;
                        }
                        if (doc.fullscreenElement) {
                            await FullscreenManager.exit();
                            FullscreenManager._toast('🧩 已退出全屏', 900);
                        } else {
                            await FullscreenManager.request();
                            FullscreenManager._toast('🖥 已进入全屏', 900);
                        }
                    } catch {
                        FullscreenManager._toast('⚠️ 全屏请求失败', 1200);
                    }
                }
            }

            window.TU = window.TU || {};
            window.TU.FullscreenManager = FullscreenManager;
        })();
<!-- ========================= MODULE: systems/audio ========================= -->
class AudioManager {
            constructor(settings) {
                this.settings = settings;
                this.ctx = null;
                this._noiseBuf = null;
                this._armed = false;
            }
            arm() {
                if (this._armed) return;
                this._armed = true;
                const armNow = () => {
                    if (!this.ctx) {
                        const AC = window.AudioContext || window.webkitAudioContext;
                        if (!AC) return;
                        this.ctx = new AC();
                        this._noiseBuf = this._makeNoiseBuffer();
                    }
                    if (this.ctx && this.ctx.state === 'suspended') {
                        this.ctx.resume().catch(() => { });
                    }
                };
                window.addEventListener('pointerdown', armNow, { once: true, passive: true });
                window.addEventListener('touchstart', armNow, { once: true, passive: true });
                window.addEventListener('keydown', armNow, { once: true, passive: true });
            }
            setVolume(v01) { this.settings.sfxVolume = Math.max(0, Math.min(1, v01)); }
            _makeNoiseBuffer() {
                if (!this.ctx) return null;
                const sr = this.ctx.sampleRate;
                const len = Math.floor(sr * 0.12);
                const b = this.ctx.createBuffer(1, len, sr);
                const d = b.getChannelData(0);
                for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
                return b;
            }
            _gain(v) {
                if (!this.ctx) return null;
                const g = this.ctx.createGain();
                g.gain.value = v;
                return g;
            }
            beep(freq = 440, dur = 0.06, type = 'sine', vol = 1) {
                if (!this.ctx) return;
                const v = (this.settings.sfxVolume || 0) * vol;
                if (v <= 0.0001) return;

                const o = this.ctx.createOscillator();
                o.type = type;
                o.frequency.value = freq;

                const g = this._gain(0);
                const now = this.ctx.currentTime;
                g.gain.setValueAtTime(0.0001, now);
                g.gain.exponentialRampToValueAtTime(v, now + 0.01);
                g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

                o.connect(g);
                g.connect(this.ctx.destination);
                o.start(now);
                o.stop(now + dur + 0.02);
            }
            noise(dur = 0.08, vol = 1) {
                if (!this.ctx || !this._noiseBuf) return;
                const v = (this.settings.sfxVolume || 0) * vol;
                if (v <= 0.0001) return;

                const src = this.ctx.createBufferSource();
                src.buffer = this._noiseBuf;

                const g = this._gain(0);
                const now = this.ctx.currentTime;
                g.gain.setValueAtTime(0.0001, now);
                g.gain.exponentialRampToValueAtTime(v, now + 0.01);
                g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

                src.connect(g);
                g.connect(this.ctx.destination);
                src.start(now);
                src.stop(now + dur + 0.02);
            }
            play(kind) {
                // 验证kind参数
                const validKinds = ['mine', 'place', 'pickup', 'ui', 'error'];
                if (!validKinds.includes(kind)) {
                    console.warn('[AudioManager] Invalid sound kind:', kind);
                    return;
                }
                
                try {
                    switch (kind) {
                        case 'mine': 