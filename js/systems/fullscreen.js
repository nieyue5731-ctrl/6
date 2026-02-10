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