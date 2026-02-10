                target = Math.max(0, Math.min(target, mode === 'rain' ? 140 : 110));
                if (this.particles.length < target) this._spawn(target - this.particles.length, mode, wInt, nightFactor);
                else if (this.particles.length > target) {
                    for (let i = this.particles.length - 1; i >= target; i--) {
                        const p = this.particles.pop();
                        if (p && p.parentNode) p.parentNode.removeChild(p);
                    }
                }

                // 萤火虫：夜晚因子变化时，才更新每个粒子 opacity
                if (mode === 'firefly') {
                    if (Math.abs(nightFactor - this._night) > 0.03) {
                        this._night = nightFactor;
                        for (const p of this.particles) {
                            const o = (p._baseOpacity || 1) * nightFactor;
                            p.style.opacity = o.toFixed(3);
                        }
                    }
                }
            }

            _spawn(n, mode, intensity, nightFactor) {
                const frag = document.createDocumentFragment();

                for (let i = 0; i < n; i++) {
                    const p = document.createElement('div');

                    if (mode === 'firefly') {
                        p.className = 'firefly';
                        p.style.left = (Math.random() * 100).toFixed(2) + '%';
                        p.style.top = (30 + Math.random() * 40).toFixed(2) + '%';
                        p.style.animationDelay = (-Math.random() * 8).toFixed(2) + 's';
                        p.style.animationDuration = (6 + Math.random() * 4).toFixed(2) + 's';
                        const base = 0.2 + Math.random() * 0.8;
                        p._baseOpacity = base;
                        p.style.opacity = (base * nightFactor).toFixed(3);
                    }
                    else if (mode === 'rain') {
                        p.className = 'raindrop';
                        p.style.left = (Math.random() * 100).toFixed(2) + '%';
                        p.style.top = (-20 - Math.random() * 35).toFixed(2) + '%';
                        const len = 10 + Math.random() * 18;
                        p.style.height = len.toFixed(1) + 'px';
                        p.style.opacity = (0.25 + Math.random() * 0.55).toFixed(3);
                        const baseDur = 1.05 - 0.45 * intensity;
                        const dur = Math.max(0.45, baseDur + (Math.random() * 0.35));
                        p.style.animationDuration = dur.toFixed(2) + 's';
                        p.style.animationDelay = (-Math.random() * 1.5).toFixed(2) + 's';
                    }
                    else if (mode === 'snow') {
                        p.className = 'snowflake';
                        p.className = 'snowflake';
                        p.style.left = (Math.random() * 100).toFixed(2) + '%';
                        p.style.top = (-10 - Math.random() * 25).toFixed(2) + '%';
                        const size = 2 + Math.random() * 3.5;
                        p.style.width = size.toFixed(1) + 'px';
                        p.style.height = size.toFixed(1) + 'px';
                        p.style.opacity = (0.35 + Math.random() * 0.55).toFixed(3);
                        const drift = (Math.random() * 80 - 40).toFixed(0) + 'px';
                        p.style.setProperty('--drift', drift);
                        const baseDur = 6.5 - 2.2 * intensity;
                        const dur = Math.max(3.0, baseDur + (Math.random() * 3.0));
                        p.style.animationDuration = dur.toFixed(2) + 's';
                        p.style.animationDelay = (-Math.random() * 3.5).toFixed(2) + 's';
                    }
                    else {
                        continue;
                    }

                    frag.appendChild(p);
                    this.particles.push(p);
                }

                this.container.appendChild(frag);
            }

            _clearAll() {
                for (const p of this.particles) {
                    if (p && p.parentNode) p.parentNode.removeChild(p);
                }
                this.particles.length = 0;
                this._night = 0;
                this._lastOpacity = -1;
            }
        }

        // ═══════════════════════════════════════════════════════════════════════════════
        //                                      玩家

        // ───────────────────────── Exports ─────────────────────────
        window.TU = window.TU || {};
        Object.assign(window.TU, { AmbientParticles });
<!-- ========================= SECTION: Entities ========================= -->

    <!-- ========================= MODULE: entities/player ========================= -->
// ═══════════════════════════════════════════════════════════════════════════════
        class Player {
            constructor(x, y) {
                this.x = x; this.y = y;
                this.w = 16; this.h = 40;
                this.vx = 0; this.vy = 0;
                this.grounded = false;
                this.facingRight = true;
                this.health = 100; this.maxHealth = 100;
                this.mana = 50; this.maxMana = 50;
                this.animFrame = 0; this.animTimer = 0;
                // Sprint state
                // - _sprinting: raw "wants sprint" from input (hold/shift)
                // - _sprintActive: sprint is actually active (ground-only, with perfect-landing resume)
                this._sprinting = false;
                this._sprintActive = false;
                this._sprintBoostMs = 0;
                this._sprintVfxMs = 0;
                this._sprintLeanMs = 0;
                this._sprintCarryArmed = false;
                this._perfectLandMs = 0;
                this.inventory = [
                    { id: 'pickaxe', name: '铜镐', count: 1, power: 40, speed: 2, icon: '⛏️' },
                    { id: BLOCK.DIRT, name: '土块', count: 50 },
                    { id: BLOCK.STONE, name: '石块', count: 50 },
                    { id: BLOCK.PLANKS, name: '木板', count: 30 },
                    { id: BLOCK.TORCH, name: '火把', count: 50 },
                    { id: BLOCK.GLASS, name: '玻璃', count: 20 }
                    // 快捷栏预留3个空位给新挖掘的物品
                ];
                this.selectedSlot = 0;
                // 预生成玩家像素 Sprite（头+身体），避免每帧逐像素 fillRect（性能大幅提升）
                if (!Player._spriteCanvases) Player._initSpriteCache();

                // 跳跃手感：土狼时间 + 跳跃缓冲 + 防按住连跳
                this._jumpHeld = false;
                this._coyoteMs = 0;
                this._jumpBufferMs = 0;
            }

            static _initSpriteCache() {
                // 颜色表与原 render() 内定义保持一致
                const colors = {
                    '#': '#ffcc80', // 皮肤
                    'X': '#7e57c2', // 紫色上衣
                    'Y': '#5e35b1', // 衣服阴影
                    'L': '#455a64', // 裤子
                    'H': '#3e2723', // 头发深色
                    'h': '#5d4037', // 头发亮色
                    'E': '#ffffff', // 眼白
                    'e': '#333333', // 瞳孔
                    'S': '#212121', // 鞋子
                    'G': '#ffd700', // 皮带扣