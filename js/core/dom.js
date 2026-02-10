        // ───────────────────────────────────────────────────────────────────────────────
        //                               PatchManager（统一补丁/包裹标记）
        // 目的：合并散落的 __tu_xxxWrapped 标志逻辑，提升可维护性；并提供 once/wrap 工具。
        // ───────────────────────────────────────────────────────────────────────────────
        class PatchManager {

            /** 仅执行一次 */
            static once(key, fn) {
                if (PatchManager.flags[key]) return false;
                PatchManager.flags[key] = 1;
                try { fn && fn(); } catch (e) { console.warn('[TU] patch once failed', key, e); }
                return true;
            }
            /** 包裹原型方法，仅一次；wrapper: (orig) => function */
            static wrapProto(proto, method, key, wrapper) {
                if (!proto) return false;
                const orig = proto[method];
                if (typeof orig !== 'function') return false;
                const mark = '__tu_wrap_' + key;
                if (orig[mark]) return false;
                const wrapped = wrapper(orig);
                try { wrapped[mark] = true; } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }
                proto[method] = wrapped;
                return true;
            }
        }
        PatchManager.flags = (window.__TU_PATCH_ONCE__ = window.__TU_PATCH_ONCE__ || Object.create(null));

        // ───────────────────────────────────────────────────────────────────────────────
        //                    Backdrop-filter 支持检测（无则自动降级）
        // ───────────────────────────────────────────────────────────────────────────────
        (function detectBackdropFilterSupport() {
            try {
                const ok = !!(window.CSS && (CSS.supports('backdrop-filter: blur(1px)') || CSS.supports('-webkit-backdrop-filter: blur(1px)')));
                document.documentElement.classList.toggle('no-backdrop', !ok);
            } catch {
                document.documentElement.classList.add('no-backdrop');
            }
        })();

        // ───────────────────────── Exports ─────────────────────────
        window.TU = window.TU || {};
        Object.assign(window.TU, { PatchManager });
