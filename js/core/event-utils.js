/**
 * EventManager - 统一事件管理，防止内存泄漏
 */
class EventManager {
    constructor() {
        this.listeners = [];
        this._destroyed = false;
    }
    add(target, event, handler, options) {
        if (this._destroyed) return;
        target.addEventListener(event, handler, options);
        this.listeners.push({target, event, handler, options});
    }
    removeAll() {
        for (const {target, event, handler} of this.listeners) {
            try { target.removeEventListener(event, handler); } catch (e) {}
        }
        this.listeners = [];
    }
    destroy() {
        this.removeAll();
        this._destroyed = true;
    }
}
window.TU = window.TU || {};
window.TU.EventManager = EventManager;


// Safe utilities for robust code
// Only define simple safe helpers if more robust versions haven't been
// provided by TU_Defensive. These fallbacks are intentionally minimal and
// should not override the enhanced implementations (e.g. those bound to
// BoundaryChecks or SafeAccess) defined earlier. If `window.safeGet` or
// other helpers already exist, we leave them intact.
if (typeof window.safeGet === 'undefined') {
    window.safeGet = function(arr, index, defaultValue) {
        if (!arr || index < 0 || index >= arr.length) return defaultValue;
        return arr[index];
    };
}
if (typeof window.safeGetProp === 'undefined') {
    window.safeGetProp = function(obj, prop, defaultValue) {
        if (!obj || typeof obj !== 'object') return defaultValue;
        return obj[prop] !== undefined ? obj[prop] : defaultValue;
    };
}
if (typeof window.safeJSONParse === 'undefined') {
    window.safeJSONParse = function(str, defaultValue) {
        try { return JSON.parse(str); } catch (e) { return defaultValue; };
    };
}
if (typeof window.clamp === 'undefined') {
    window.clamp = function(v, min, max) {
        return Math.max(min, Math.min(max, v));
    };
}
if (typeof window.lerp === 'undefined') {
    window.lerp = function(a, b, t) {
        return a + (b - a) * t;
    };
}


// EventUtils (throttle, debounce, rafThrottle)
        // ═══════════════════ 事件优化工具 ═══════════════════
        const EventUtils = {
            throttle(fn, delay) {
                let last = 0;
                let timer = null;
                return function (...args) {
                    const now = Date.now();
                    if (now - last >= delay) {
                        last = now;
                        fn.apply(this, args);
                    } else if (!timer) {
                        timer = setTimeout(() => {
                            timer = null;
                            last = Date.now();
                            fn.apply(this, args);
                        }, delay - (now - last));
                    }
                };
            },

            debounce(fn, delay) {
                let timer = null;
                return function (...args) {
                    clearTimeout(timer);
                    timer = setTimeout(() => fn.apply(this, args), delay);
                };
            },

            // RAF节流 - 确保每帧最多执行一次 (防御性重构版)
            rafThrottle(fn) {
                // 验证函数参数
                if (typeof fn !== 'function') {
                    console.warn('[EventUtils.rafThrottle] Invalid function');
                    return () => {};
                }
                
                let scheduled = false;
                let lastArgs = null;
                let rafId = null;
                
                return function (...args) {
                    lastArgs = args;
                    if (!scheduled) {
                        scheduled = true;
                        rafId = requestAnimationFrame(() => {
                            scheduled = false;
                            rafId = null;
                            try {
                                fn.apply(this, lastArgs);
                            } catch (e) {
                                console.error('[EventUtils.rafThrottle] Callback error:', e);
                            }
                            lastArgs = null; // 清理引用
                        });
                    }
                };
            },
            
            // 带取消功能的throttle
            throttleCancellable(fn, delay) {
                if (typeof fn !== 'function') {
                    console.warn('[EventUtils.throttleCancellable] Invalid function');
                    return { call: () => {}, cancel: () => {} };
                }
                
                let last = 0;
                let timer = null;
                
                const call = function (...args) {
                    const now = Date.now();
                    if (now - last >= delay) {
                        last = now;
                        clearTimeout(timer);
                        timer = null;
                        try {
                            fn.apply(this, args);
                        } catch (e) {
                            console.error('[EventUtils.throttleCancellable] Error:', e);
                        }
                    } else if (!timer) {
                        timer = setTimeout(() => {
                            timer = null;
                            last = Date.now();
                            try {
                                fn.apply(this, args);
                            } catch (e) {
                                console.error('[EventUtils.throttleCancellable] Delayed error:', e);
                            }
                        }, delay - (now - last));
                    }
                };
                
                const cancel = () => {
                    clearTimeout(timer);
                    timer = null;
                    last = 0;
                };
                
                return { call, cancel };
            }
        };