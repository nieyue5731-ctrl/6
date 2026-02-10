window.addEventListener('load', () => {
                                    const SAFE = window.TU_SAFE || {};
                                    const report = (err, ctx) => {
                                        try {
                                            if (SAFE && typeof SAFE.reportError === 'function') SAFE.reportError(err, ctx);
                                            else console.error(err);
                                        } catch (e) {
                                            try { console.error(err); } catch { }
                                        }
                                    };

                                    try {
                                        // Ensure optional turbo hooks are installed before boot (idempotent)
                                        try { if (window.__TU_APPLY_TURBO_PATCHES__) window.__TU_APPLY_TURBO_PATCHES__(); } catch (e) { try { console.warn('[Boot] Turbo patches failed', e); } catch (_) { } }

                                        const game = new Game();
                                        // 暴露实例：便于调试，也便于错误兜底层在异常时停帧/暂停
                                        window.__GAME_INSTANCE__ = game;
                                        window.game = game; // 兼容旧的 window.game 引用（错误兜底/健康检查/调试）


                                        const p = game.init();
                                        if (p && typeof p.catch === 'function') {
                                            p.catch((e) => report(e, { phase: 'init' }));
                                        }
                                    } catch (e) {
                                        report(e, { phase: 'boot' });
                                    }
                                });
/**
                                 * Runtime Optimization Patch (cleaned)
                                 * - Renderer: skip near-black tiles
                                 * - Removed duplicate TouchController.getInput (already zero-alloc in class)
                                 * - Removed no-op TileLogicEngine wrapper
                                 * - Removed unsafe game.loop wrapping (adaptive substeps handled in Game.loop itself)
                                 */
                                (function () {
                                    'use strict';

                                    // Renderer: skip drawing tiles that are too dark to see
                                    if (typeof Renderer !== 'undefined') {
                                        const RP = Renderer.prototype;
                                        const originalDrawTile = RP.drawTile;
                                        if (originalDrawTile) {
                                            RP.drawTile = function (ctx, id, x, y, size, light) {
                                                if (light <= 0.05) return;
                                                originalDrawTile.call(this, ctx, id, x, y, size, light);
                                            };
                                        }
                                    }
                                })();
