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