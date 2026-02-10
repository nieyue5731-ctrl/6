// ═══════════════════════════════════════════════════════════════════════════════
        //                                纹理生成器 (像素艺术大师版)
        // ═══════════════════════════════════════════════════════════════════════════════
        class TextureGenerator {
            constructor() {
                this.cache = []; // Array cache: blockId -> canvas|null，比 Map 更快
                this.glowCache = []; // 发光贴图缓存：blockId -> canvas|null
                // 预定义调色板
                this.palette = {
                    dirt: ['#5d4037', '#4e342e', '#3e2723', '#795548'],
                    grass: ['#4caf50', '#388e3c', '#2e7d32', '#81c784'],
                    stone: ['#9e9e9e', '#757575', '#616161', '#424242'],
                    wood: ['#8d6e63', '#6d4c41', '#5d4037', '#4e342e'],
                    sand: ['#fff176', '#fdd835', '#fbc02d', '#f9a825']
                };
            }

            get(blockId) {
                // Array 索引比 Map.has/get 更快；用 undefined 作为“未缓存”哨兵
                const cached = this.cache[blockId];
                if (cached !== undefined) return cached;

                const data = BLOCK_DATA[blockId];
                if (!data?.color) {
                    this.cache[blockId] = null;
                    return null;
                }

                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = CONFIG.TILE_SIZE;
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                // 禁用平滑以获得清脆的像素感
                ctx.imageSmoothingEnabled = false;

                this._drawPixelArt(ctx, blockId, data);
                this.cache[blockId] = canvas;
                return canvas;
            }

            getGlow(blockId) {
                // 仅对发光方块生成“预烘焙辉光贴图”，避免每格 ctx.save/shadowBlur 的高开销
                const cached = this.glowCache[blockId];
                if (cached !== undefined) return cached;

                const base = this.get(blockId);
                if (!base) {
                    this.glowCache[blockId] = null;
                    return null;
                }

                // BLOCK_LIGHT / BLOCK_COLOR 在后续常量区定义；方法执行时已就绪即可
                const bl = (typeof BLOCK_LIGHT !== 'undefined' && BLOCK_LIGHT[blockId]) ? BLOCK_LIGHT[blockId] : 0;
                if (bl <= 5) {
                    this.glowCache[blockId] = null;
                    return null;
                }

                const pad = Math.max(2, Math.min(24, Math.ceil(bl * 1.6)));
                const size = CONFIG.TILE_SIZE + pad * 2;

                const glow = document.createElement('canvas');
                glow.width = glow.height = size;
                const gctx = glow.getContext('2d', { alpha: true });
                gctx.imageSmoothingEnabled = false;

                gctx.clearRect(0, 0, size, size);
                gctx.save();
                gctx.shadowColor = (typeof BLOCK_COLOR !== 'undefined' && BLOCK_COLOR[blockId]) ? BLOCK_COLOR[blockId] : (BLOCK_DATA[blockId]?.color || '#ffffff');
                gctx.shadowBlur = bl * 2;
                gctx.drawImage(base, pad, pad);
                gctx.restore();

                // 给渲染端一个 pad 信息（用于绘制时回退偏移）
                glow.__pad = pad;

                this.glowCache[blockId] = glow;
                return glow;
            }

            _drawPixel(ctx, x, y, color) {
                ctx.fillStyle = color;
                ctx.fillRect(x, y, 1, 1);
            }

            // 使用像素矩阵绘制
            _drawMatrix(ctx, matrix, colors) {
                for (let y = 0; y < 16; y++) {
                    for (let x = 0; x < 16; x++) {
                        const char = matrix[y] ? matrix[y][x] : '.';
                        if (colors[char]) {
                            this._drawPixel(ctx, x, y, colors[char]);
                        }
                    }
                }
            }

            _drawPixelArt(ctx, id, data) {
                const s = CONFIG.TILE_SIZE;
                const p = this.palette;

                // 基础底色填充
                const baseColor = data.color || '#F0F';

                // 生成随机像素纹理的辅助函数
                const fillNoise = (colors, density = 0.3) => {
                    for (let x = 0; x < s; x++) {
                        for (let y = 0; y < s; y++) {
                            if (Math.random() < density) {
                                const c = colors[Math.floor(Math.random() * colors.length)];
                                this._drawPixel(ctx, x, y, c);
                            }
                        }
                    }
                };

                switch (id) {
                    case BLOCK.DIRT:
                        // 土块：深浅不一的噪点
                        ctx.fillStyle = p.dirt[0]; ctx.fillRect(0, 0, s, s);
                        fillNoise(p.dirt, 0.5);
                        break;

                    case BLOCK.GRASS:
                    case BLOCK.SNOW_GRASS:
                    case BLOCK.JUNGLE_GRASS:
                        // 侧面草方块：顶部是草，下面是土
                        const isSnow = id === BLOCK.SNOW_GRASS;
                        const topColors = isSnow ? ['#fff', '#eee', '#ddd'] :
                            (id === BLOCK.JUNGLE_GRASS ? ['#66bb6a', '#43a047', '#2e7d32'] : p.grass);
                        const soilColors = id === BLOCK.JUNGLE_GRASS ? ['#5d4037', '#4e342e'] : p.dirt;

                        // 土壤部分
                        ctx.fillStyle = soilColors[0]; ctx.fillRect(0, 0, s, s);
                        fillNoise(soilColors, 0.4);

                        // 草顶 (3-5像素厚)
                        ctx.fillStyle = topColors[1];
                        ctx.fillRect(0, 0, s, 4);

                        // 草的边缘（垂下的像素）
                        for (let x = 0; x < s; x++) {
                            const drop = Math.floor(Math.random() * 3) + 1;
                            ctx.fillStyle = topColors[Math.floor(Math.random() * topColors.length)];
                            ctx.fillRect(x, 0, 1, 4 + drop);
                            // 偶尔的高光
                            if (Math.random() > 0.8) {
                                ctx.fillStyle = topColors[0];
                                ctx.fillRect(x, 1, 1, 1);
                            }
                        }
                        break;

                    case BLOCK.STONE:
                    case BLOCK.COBBLESTONE:
                    case BLOCK.MOSSY_STONE:
                    case BLOCK.GRANITE:
                    case BLOCK.MARBLE:
                        // 石头纹理：不规则的层状或块状
                        const stoneBase = id === BLOCK.GRANITE ? '#4e342e' : (id === BLOCK.MARBLE ? '#f5f5f5' : '#757575');
                        const stoneDark = id === BLOCK.GRANITE ? '#3e2723' : (id === BLOCK.MARBLE ? '#e0e0e0' : '#616161');

                        ctx.fillStyle = stoneBase; ctx.fillRect(0, 0, s, s);

                        if (id === BLOCK.COBBLESTONE) {
                            // 圆石：画几个圆圈轮廓
                            ctx.fillStyle = '#00000033'; // 阴影缝隙
                            ctx.fillRect(2, 1, 10, 1); ctx.fillRect(1, 2, 1, 4); ctx.fillRect(12, 2, 1, 4); ctx.fillRect(2, 6, 10, 1);
                            ctx.fillRect(0, 8, 6, 1); ctx.fillRect(5, 9, 1, 4); ctx.fillRect(0, 13, 6, 1);
                            ctx.fillRect(7, 8, 9, 1); ctx.fillRect(7, 9, 1, 5); ctx.fillRect(15, 9, 1, 5);
                        } else {
                            // 天然石：横向裂纹
                            for (let i = 0; i < 8; i++) {
                                const sx = Math.floor(Math.random() * s);
                                const sy = Math.floor(Math.random() * s);
                                const len = Math.floor(Math.random() * 5) + 2;
                                ctx.fillStyle = stoneDark;
                                ctx.fillRect(sx, sy, len, 1);
                            }
                            fillNoise([stoneBase, stoneDark], 0.2);
                        }

                        if (id === BLOCK.MOSSY_STONE) {
                            fillNoise(p.grass, 0.2); // 苔藓斑点
                        }
                        break;

                    case BLOCK.WOOD:
                    case BLOCK.LOG:
                        // 原木：树皮纹理（垂直）
                        ctx.fillStyle = '#5d4037'; ctx.fillRect(0, 0, s, s);
                        for (let x = 1; x < s; x += 2) {
                            ctx.fillStyle = Math.random() > 0.5 ? '#4e342e' : '#3e2723';
                            ctx.fillRect(x, 0, 1, s);
                            if (Math.random() > 0.7) ctx.fillRect(x + 1, Math.random() * s, 1, 2); // 树节
                        }
                        break;

                    case BLOCK.PLANKS:
                        // 木板：水平条纹
                        ctx.fillStyle = '#8d6e63'; ctx.fillRect(0, 0, s, s);
                        // 分隔线
                        ctx.fillStyle = '#4e342e';
                        ctx.fillRect(0, 4, s, 1);
                        ctx.fillRect(0, 9, s, 1);
                        ctx.fillRect(0, 14, s, 1);
                        // 随机噪点模拟木纹
                        fillNoise(['#795548', '#a1887f'], 0.1);
                        break;

                    case BLOCK.BRICK:
                        // 砖块：交错排列
                        ctx.fillStyle = '#8d6e63'; ctx.fillRect(0, 0, s, s); // 灰缝
                        const bCol = '#d32f2f';
                        const bLit = '#ef5350';
                        const bDrk = '#b71c1c';

                        const drawOneBrick = (x, y, w, h) => {
                            ctx.fillStyle = bCol; ctx.fillRect(x, y, w, h);
                            ctx.fillStyle = bLit; ctx.fillRect(x, y, w - 1, 1); ctx.fillRect(x, y, 1, h - 1);
                            ctx.fillStyle = bDrk; ctx.fillRect(x + w - 1, y, 1, h); ctx.fillRect(x, y + h - 1, w, 1);
                        };

                        drawOneBrick(0, 0, 7, 7);
                        drawOneBrick(8, 0, 8, 7);
                        drawOneBrick(0, 8, 3, 7);
                        drawOneBrick(4, 8, 8, 7);
                        drawOneBrick(13, 8, 3, 7);
                        break;

                    case BLOCK.LEAVES:
                        // 树叶：通透的像素点簇
                        // 不清除背景，让它透明
                        const leafColors = ['#2e7d32', '#388e3c', '#43a047'];
                        for (let x = 0; x < s; x += 2) {
                            for (let y = 0; y < s; y += 2) {
                                if (Math.random() > 0.3) {
                                    ctx.fillStyle = leafColors[Math.floor(Math.random() * leafColors.length)];
                                    ctx.fillRect(x, y, 2, 2);
                                    // 阴影
                                    if (Math.random() > 0.5) {
                                        ctx.fillStyle = '#1b5e20';
                                        ctx.fillRect(x + 1, y + 1, 1, 1);
                                    }
                                }
                            }
                        }
                        break;

                    case BLOCK.GLASS:
                        // 玻璃：边框 + 反光
                        ctx.fillStyle = 'rgba(225, 245, 254, 0.2)'; ctx.fillRect(1, 1, 14, 14);
                        ctx.strokeStyle = '#81d4fa'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, 15, 15);
                        // 反光条
                        ctx.fillStyle = 'rgba(255,255,255,0.6)';
                        ctx.fillRect(3, 3, 2, 2);
                        ctx.fillRect(5, 5, 2, 2);
                        ctx.fillRect(10, 10, 3, 3);
                        break;

                    case BLOCK.ORE_COPPER:
                    case BLOCK.ORE_IRON:
                    case BLOCK.ORE_SILVER:
                    case BLOCK.ORE_GOLD:
                    case BLOCK.ORE_DIAMOND:
                    case BLOCK.COPPER_ORE: case BLOCK.IRON_ORE: case BLOCK.SILVER_ORE:
                    case BLOCK.GOLD_ORE: case BLOCK.DIAMOND_ORE:
                        // 矿石：石头背景 + 宝石镶嵌
                        this._drawPixelArt(ctx, BLOCK.STONE, BLOCK_DATA[BLOCK.STONE]);

                        let oreC = '#FFF';
                        if (id === BLOCK.COPPER_ORE) oreC = '#e67e22';
                        if (id === BLOCK.IRON_ORE) oreC = '#d7ccc8';
                        if (id === BLOCK.SILVER_ORE) oreC = '#e0e0e0';
                        if (id === BLOCK.GOLD_ORE) oreC = '#ffd700';
                        if (id === BLOCK.DIAMOND_ORE) oreC = '#29b6f6';
                        if (data.color) oreC = data.color;

                        for (let i = 0; i < 4; i++) {
                            const ox = Math.floor(Math.random() * 12) + 2;
                            const oy = Math.floor(Math.random() * 12) + 2;
                            // 矿石形状
                            ctx.fillStyle = oreC;
                            ctx.fillRect(ox, oy, 2, 2);
                            ctx.fillRect(ox - 1, oy, 1, 1);
                            ctx.fillRect(ox, oy - 1, 1, 1);
                            // 高光
                            ctx.fillStyle = '#ffffffaa';
                            ctx.fillRect(ox, oy, 1, 1);
                        }
                        break;

                    case BLOCK.TORCH:
                        // 火把
                        ctx.fillStyle = '#5d4037'; ctx.fillRect(7, 6, 2, 10); // 柄
                        // 火焰中心
                        ctx.fillStyle = '#ffeb3b'; ctx.fillRect(6, 4, 4, 4);
                        ctx.fillStyle = '#fff'; ctx.fillRect(7, 5, 2, 2);
                        // 外焰
                        ctx.fillStyle = '#ff5722';
                        ctx.fillRect(7, 2, 2, 2);
                        ctx.fillRect(6, 4, 1, 1); ctx.fillRect(9, 4, 1, 1);
                        break;

                    case BLOCK.SAND:
                        ctx.fillStyle = '#fff59d'; ctx.fillRect(0, 0, s, s);
                        // 波浪纹理
                        ctx.fillStyle = '#fdd835';
                        for (let y = 2; y < s; y += 4) {
                            for (let x = 0; x < s; x++) {
                                if ((x + y) % 4 === 0) ctx.fillRect(x, y, 1, 1);
                            }
                        }
                        fillNoise(['#fbc02d'], 0.1);
                        break;

                    case BLOCK.MUSHROOM:
                        // 蘑菇
                        ctx.fillStyle = '#fff'; ctx.fillRect(7, 10, 2, 6); // 茎
                        // 伞盖
                        ctx.fillStyle = '#e91e63';
                        ctx.fillRect(4, 7, 8, 3);
                        ctx.fillRect(5, 6, 6, 1);
                        // 斑点
                        ctx.fillStyle = '#f8bbd0';
                        ctx.fillRect(5, 8, 1, 1); ctx.fillRect(9, 7, 1, 1);
                        break;

                    case BLOCK.FLOWER_RED:
                    case BLOCK.FLOWER_YELLOW:
                    case BLOCK.PINK_FLOWER:
                    case BLOCK.BLUE_FLOWER:
                        const stemC = '#4caf50';
                        ctx.fillStyle = stemC; ctx.fillRect(7, 8, 2, 8); // 茎
                        // 叶
                        ctx.fillRect(5, 12, 2, 1); ctx.fillRect(9, 11, 2, 1);
                        // 花瓣
                        let petalC = '#f44336';
                        if (id === BLOCK.FLOWER_YELLOW) petalC = '#ffeb3b';
                        if (id === BLOCK.PINK_FLOWER) petalC = '#f48fb1';
                        if (id === BLOCK.BLUE_FLOWER) petalC = '#64b5f6';
                        ctx.fillStyle = petalC;
                        ctx.fillRect(6, 6, 4, 4);
                        ctx.fillRect(7, 5, 2, 6);
                        ctx.fillRect(5, 7, 6, 2);
                        // 花蕊
                        ctx.fillStyle = '#fff'; ctx.fillRect(7, 7, 2, 2);
                        break;

                    case BLOCK.SUNFLOWER:
                        ctx.fillStyle = '#4caf50'; ctx.fillRect(7, 6, 2, 10); // 茎
                        ctx.fillRect(5, 10, 2, 1); ctx.fillRect(9, 9, 2, 1);
                        // 花瓣 - 向日葵
                        ctx.fillStyle = '#ffeb3b';
                        for (let i = 0; i < 8; i++) {
                            const angle = (i / 8) * Math.PI * 2;
                            const px = 8 + Math.cos(angle) * 4;
                            const py = 4 + Math.sin(angle) * 4;
                            ctx.fillRect(Math.floor(px) - 1, Math.floor(py) - 1, 3, 3);
                        }
                        ctx.fillStyle = '#8d6e63'; ctx.fillRect(6, 2, 4, 4); // 中心
                        break;

                    case BLOCK.FERN:
                        ctx.fillStyle = '#2e7d32';
                        ctx.fillRect(7, 6, 2, 10);
                        // 蕨类叶片
                        for (let i = 0; i < 5; i++) {
                            const y = 6 + i * 2;
                            ctx.fillRect(4, y, 3, 1);
                            ctx.fillRect(9, y + 1, 3, 1);
                        }
                        break;

                    case BLOCK.VINE:
                        ctx.fillStyle = '#388e3c';
                        ctx.fillRect(7, 0, 2, 16);
                        ctx.fillRect(5, 3, 2, 1);
                        ctx.fillRect(9, 6, 2, 1);
                        ctx.fillRect(4, 10, 2, 1);
                        ctx.fillRect(10, 13, 2, 1);
                        break;

                    case BLOCK.BAMBOO:
                        ctx.fillStyle = '#7cb342'; ctx.fillRect(6, 0, 4, 16);
                        ctx.fillStyle = '#689f38';
                        ctx.fillRect(6, 3, 4, 1);
                        ctx.fillRect(6, 8, 4, 1);
                        ctx.fillRect(6, 13, 4, 1);
                        ctx.fillStyle = '#8bc34a';
                        ctx.fillRect(7, 0, 2, 16);
                        break;

                    case BLOCK.CHERRY_LEAVES:
                        const cherryColors = ['#f48fb1', '#f8bbd9', '#fce4ec', '#ec407a'];
                        for (let x = 0; x < s; x += 2) {
                            for (let y = 0; y < s; y += 2) {
                                if (Math.random() > 0.25) {
                                    ctx.fillStyle = cherryColors[Math.floor(Math.random() * cherryColors.length)];
                                    ctx.fillRect(x, y, 2, 2);
                                }
                            }
                        }
                        break;

                    case BLOCK.PINE_LEAVES:
                        const pineColors = ['#1b5e20', '#2e7d32', '#388e3c'];
                        for (let x = 0; x < s; x++) {
                            for (let y = 0; y < s; y++) {
                                if (Math.random() > 0.2) {
                                    ctx.fillStyle = pineColors[Math.floor(Math.random() * pineColors.length)];
                                    ctx.fillRect(x, y, 1, 1);
                                }
                            }
                        }
                        break;

                    case BLOCK.PALM_LEAVES:
                        const palmColors = ['#7cb342', '#8bc34a', '#9ccc65'];
                        for (let x = 0; x < s; x += 2) {
                            for (let y = 0; y < s; y += 2) {
                                if (Math.random() > 0.3) {
                                    ctx.fillStyle = palmColors[Math.floor(Math.random() * palmColors.length)];
                                    ctx.fillRect(x, y, 2, 2);
                                }
                            }
                        }
                        break;

                    case BLOCK.SANDSTONE:
                        ctx.fillStyle = '#d4a574'; ctx.fillRect(0, 0, s, s);
                        ctx.fillStyle = '#c9956c';
                        ctx.fillRect(0, 4, s, 1);
                        ctx.fillRect(0, 10, s, 1);
                        fillNoise(['#deb887', '#c9956c'], 0.2);
                        break;

                    case BLOCK.RED_SAND:
                        ctx.fillStyle = '#c75b39'; ctx.fillRect(0, 0, s, s);
                        fillNoise(['#b74a2a', '#d96c4a'], 0.4);
                        break;

                    case BLOCK.GRAVEL:
                        ctx.fillStyle = '#757575'; ctx.fillRect(0, 0, s, s);
                        for (let i = 0; i < 20; i++) {
                            const gx = Math.floor(Math.random() * 14) + 1;
                            const gy = Math.floor(Math.random() * 14) + 1;
                            ctx.fillStyle = Math.random() > 0.5 ? '#616161' : '#9e9e9e';
                            ctx.fillRect(gx, gy, 2, 2);
                        }
                        break;

                    case BLOCK.LIMESTONE:
                        ctx.fillStyle = '#e8dcc4'; ctx.fillRect(0, 0, s, s);
                        fillNoise(['#d7c9a8', '#f5f0e0'], 0.25);
                        break;

                    case BLOCK.SLATE:
                        ctx.fillStyle = '#546e7a'; ctx.fillRect(0, 0, s, s);
                        for (let y = 2; y < s; y += 3) {
                            ctx.fillStyle = '#455a64';
                            ctx.fillRect(0, y, s, 1);
                        }
                        break;

                    case BLOCK.BASALT:
                        ctx.fillStyle = '#37474f'; ctx.fillRect(0, 0, s, s);
                        fillNoise(['#263238', '#455a64'], 0.3);
                        break;

                    case BLOCK.FROZEN_STONE:
                        ctx.fillStyle = '#b3e5fc'; ctx.fillRect(0, 0, s, s);
                        fillNoise(['#81d4fa', '#e1f5fe'], 0.3);
                        // 冰晶效果
                        ctx.fillStyle = 'rgba(255,255,255,0.5)';
                        ctx.fillRect(3, 3, 2, 2);
                        ctx.fillRect(10, 8, 2, 2);
                        break;

                    case BLOCK.GLOWSTONE:
                        ctx.fillStyle = '#ffc107'; ctx.fillRect(0, 0, s, s);
                        fillNoise(['#ffeb3b', '#ff9800', '#fff176'], 0.5);
                        // 发光效果
                        ctx.fillStyle = '#fff';
                        ctx.fillRect(4, 4, 2, 2);
                        ctx.fillRect(10, 10, 2, 2);
                        break;

                    case BLOCK.AMETHYST:
                        ctx.fillStyle = '#9c27b0'; ctx.fillRect(0, 0, s, s);
                        // 晶体纹理
                        ctx.fillStyle = '#ba68c8';
                        ctx.fillRect(3, 2, 2, 6);
                        ctx.fillRect(8, 4, 3, 8);
                        ctx.fillStyle = '#e1bee7';
                        ctx.fillRect(4, 3, 1, 4);
                        ctx.fillRect(9, 5, 1, 6);
                        break;

                    case BLOCK.MUSHROOM_GIANT:
                        ctx.fillStyle = '#8e24aa'; ctx.fillRect(0, 0, s, s);
                        fillNoise(['#7b1fa2', '#9c27b0', '#ab47bc'], 0.4);
                        // 斑点
                        ctx.fillStyle = '#e1bee7';
                        ctx.fillRect(3, 4, 2, 2);
                        ctx.fillRect(10, 8, 2, 2);
                        ctx.fillRect(6, 12, 2, 2);
                        break;

                    case BLOCK.UNDERGROUND_MUSHROOM:
                        ctx.fillStyle = '#7e57c2'; ctx.fillRect(7, 10, 2, 6);
                        ctx.fillStyle = '#5e35b1';
                        ctx.fillRect(4, 7, 8, 3);
                        ctx.fillRect(5, 6, 6, 1);
                        // 发光点
                        ctx.fillStyle = '#b39ddb';
                        ctx.fillRect(5, 8, 1, 1);
                        ctx.fillRect(9, 7, 1, 1);
                        break;

                    case BLOCK.GLOWING_MOSS:
                        ctx.fillStyle = '#00e676';
                        for (let x = 0; x < s; x += 2) {
                            for (let y = 0; y < s; y += 2) {
                                if (Math.random() > 0.4) {
                                    ctx.fillStyle = Math.random() > 0.5 ? '#00e676' : '#69f0ae';
                                    ctx.fillRect(x, y, 2, 2);
                                }
                            }
                        }
                        break;

                    case BLOCK.STALAGMITE:
                    case BLOCK.STALACTITE:
                        const isUp = id === BLOCK.STALACTITE;
                        ctx.fillStyle = '#8d6e63';
                        if (isUp) {
                            ctx.fillRect(6, 0, 4, 8);
                            ctx.fillRect(7, 8, 2, 6);
                            ctx.fillRect(7, 14, 2, 2);
                        } else {
                            ctx.fillRect(7, 0, 2, 2);
                            ctx.fillRect(7, 2, 2, 6);
                            ctx.fillRect(6, 8, 4, 8);
                        }
                        break;

                    case BLOCK.SPIDER_WEB:
                        ctx.strokeStyle = '#eeeeee';
                        ctx.lineWidth = 1;
                        // 放射线
                        for (let i = 0; i < 8; i++) {
                            const angle = (i / 8) * Math.PI * 2;
                            ctx.beginPath();
                            ctx.moveTo(8, 8);
                            ctx.lineTo(8 + Math.cos(angle) * 7, 8 + Math.sin(angle) * 7);
                            ctx.stroke();
                        }
                        // 同心环
                        for (let r = 2; r <= 6; r += 2) {
                            ctx.beginPath();
                            ctx.arc(8, 8, r, 0, Math.PI * 2);
                            ctx.stroke();
                        }
                        break;

                    case BLOCK.BONE:
                        ctx.fillStyle = '#efebe9'; ctx.fillRect(0, 0, s, s);
                        ctx.fillStyle = '#d7ccc8';
                        ctx.fillRect(2, 6, 12, 4);
                        ctx.fillRect(0, 5, 3, 6);
                        ctx.fillRect(13, 5, 3, 6);
                        break;

                    case BLOCK.TREASURE_CHEST:
                        ctx.fillStyle = '#8d6e63'; ctx.fillRect(2, 4, 12, 10);
                        ctx.fillStyle = '#5d4037';
                        ctx.fillRect(2, 4, 12, 2);
                        ctx.fillStyle = '#ffd700';
                        ctx.fillRect(6, 8, 4, 3);
                        ctx.fillRect(7, 7, 2, 1);
                        break;

                    case BLOCK.LANTERN:
                        ctx.fillStyle = '#5d4037'; ctx.fillRect(6, 0, 4, 2);
                        ctx.fillStyle = '#ff9800'; ctx.fillRect(5, 2, 6, 8);
                        ctx.fillStyle = '#ffeb3b'; ctx.fillRect(6, 3, 4, 6);
                        ctx.fillStyle = '#fff'; ctx.fillRect(7, 4, 2, 4);
                        ctx.fillStyle = '#5d4037';
                        ctx.fillRect(5, 10, 6, 2);
                        ctx.fillRect(6, 12, 4, 2);
                        break;

                    case BLOCK.MOSS:
                        for (let x = 0; x < s; x++) {
                            for (let y = 0; y < s; y++) {
                                if (Math.random() > 0.5) {
                                    ctx.fillStyle = Math.random() > 0.5 ? '#558b2f' : '#689f38';
                                    ctx.fillRect(x, y, 1, 1);
                                }
                            }
                        }
                        break;

                    default:
                        // 默认降级处理
                        ctx.fillStyle = baseColor;
                        ctx.fillRect(0, 0, s, s);
                        ctx.fillStyle = '#00000022';
                        ctx.strokeRect(0, 0, s, s);
                        fillNoise(['#ffffff33', '#00000033'], 0.2);
                }
            }
        }

        // ───────────────────────── Exports ─────────────────────────
        window.TU = window.TU || {};
        Object.assign(window.TU, { TextureGenerator });
<!-- ========================= MODULE: render/structures_json ========================= -->
[
  {
    "id": "dungeon_room_basic",
    "tags": ["dungeon", "room"],
    "weight": 3,
    "depth": [0.62, 0.92],
    "anchor": [0.5, 0.5],
    "placement": { "mode": "underground", "minSolidRatio": 0.55, "defaultWall": 2 },
    "pattern": [
      "#############",
      "#...........#",
      "#..l.....l..#",
      "#...........#",
      "#.....C.....#",
      "#...........#",
      "#..l.....l..#",
      "#...........#",
      "#############"
    ],
    "legend": {
      "#": { "tile": "DUNGEON_BRICK", "replace": "any" },
      ".": { "tile": "AIR", "wall": 2, "replace": "any" },
      "l": { "tile": "LANTERN", "replace": "any" },
      "C": { "tile": "TREASURE_CHEST", "replace": "any" }
    },
    "connectors": [
      { "x": 0, "y": 4, "dir": "left", "len": 18, "carve": true, "wall": 2 },
      { "x": 12, "y": 4, "dir": "right", "len": 18, "carve": true, "wall": 2 }
    ]
  },
  {
    "id": "ruin_shrine",
    "tags": ["ruin", "room"],
    "weight": 2,
    "depth": [0.38, 0.74],
    "anchor": [0.5, 0.5],
    "placement": { "mode": "underground", "minSolidRatio": 0.45, "defaultWall": 1 },
    "pattern": [
      "  #######  ",
      " ##.....## ",
      "##..#.#..##",
      "#...#C#...#",
      "##..#.#..##",
      " ##.....## ",
      "  #######  "
    ],
    "legend": {
      "#": { "tile": "COBBLESTONE" },
      ".": { "tile": "AIR", "wall": 1 },
      "C": { "tile": "TREASURE_CHEST" }
    },
    "connectors": [
      { "x": 5, "y": 6, "dir": "down", "len": 10, "carve": true, "wall": 1 }
    ]
  },
  {
    "id": "ancient_tree",
    "tags": ["tree"],
    "weight": 2,
    "depth": [0.05, 0.35],
    "anchor": [0.5, 1.0],
    "placement": { "mode": "surface" },
    "pattern": [
      "   LLL   ",
      "  LLLLL  ",
      " LLLLLLL ",
      "  LLLLL  ",
      "   LLL   ",
      "    T    ",
      "    T    ",
      "    T    ",
      "    T    "
    ],
    "legend": {
      "L": { "tile": "LEAVES", "replace": "air" },
      "T": { "tile": "WOOD", "replace": "any" }
    }
  }
]
<!-- ========================= SECTION: World Generation ========================= -->

    <!-- ========================= MODULE: world/world_generator ========================= -->
// ═══════════════════════════════════════════════════════════════════════════════
        //                                世界生成器 (超级增强版)
        // ═══════════════════════════════════════════════════════════════════════════════
        // ───────────────────────── StructureDescriptor System (JSON, v11-safe) ─────────────────────────
        (() => {
            const TU = window.TU = window.TU || {};
            const LS_KEY = 'TU_STRUCTURES_JSON';
            const LIMITS = Object.freeze({ MAX_W: 96, MAX_H: 96, MAX_CELLS: 4096, MAX_DESC: 256, MAX_CONN: 16 });

            const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
            const clamp01 = (n) => (n < 0 ? 0 : (n > 1 ? 1 : n));
            const clampI = (n, lo, hi) => (n < lo ? lo : (n > hi ? hi : n)) | 0;
            const asNum = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
            const asStr = (v, d = '') => (typeof v === 'string' ? v : d);

            function resolveBlockId(v) {
                if (typeof v === 'number' && Number.isFinite(v)) return clampI(v, 0, 255);
                if (typeof v === 'string') {
                    const k = v.trim();
                    if (!k || k === 'KEEP' || k === 'NULL' || k === 'null') return null;
                    if (typeof BLOCK === 'object' && k in BLOCK) return BLOCK[k];
                }
                return null;
            }
            function resolveWallId(v) {
                if (v === null || v === undefined) return null;
                if (typeof v === 'number' && Number.isFinite(v)) return clampI(v, 0, 255);
                if (typeof v === 'string') {
                    const s = v.trim();
                    if (!s) return null;
                    const n = Number(s);
                    if (Number.isFinite(n)) return clampI(n, 0, 255);
                }
                return null;
            }
            function dirVec(dir) {
                switch (dir) {
                    case 'left': return [-1, 0];
                    case 'right': return [1, 0];
                    case 'up': return [0, -1];
                    case 'down': return [0, 1];
                    default: return [0, 0];
                }
            }

            function normalizeDescriptor(raw, idx) {
                if (!isObj(raw)) return null;

                const id = asStr(raw.id, `desc_${idx}`).slice(0, 64);
                const tags = Array.isArray(raw.tags) ? raw.tags.map(t => asStr(t, '')).filter(Boolean).slice(0, 16) : [];
                const weight = Math.max(0.0001, asNum(raw.weight, 1));

                let depth = [0, 1];
                if (Array.isArray(raw.depth) && raw.depth.length >= 2) {
                    const a = clamp01(asNum(raw.depth[0], 0));
                    const b = clamp01(asNum(raw.depth[1], 1));
                    depth = a <= b ? [a, b] : [b, a];
                }

                const placement = isObj(raw.placement) ? raw.placement : {};
                const mode = placement.mode === 'surface' ? 'surface' : 'underground';
                const minSolidRatio = clamp01(asNum(placement.minSolidRatio, mode === 'underground' ? 0.5 : 0.0));
                const defaultWall = clampI(asNum(placement.defaultWall, 0), 0, 255);

                let anchor = [0.5, 0.5];
                if (Array.isArray(raw.anchor) && raw.anchor.length >= 2) {
                    anchor = [clamp01(asNum(raw.anchor[0], 0.5)), clamp01(asNum(raw.anchor[1], 0.5))];
                }

                const pat = Array.isArray(raw.pattern) ? raw.pattern.map(s => String(s).replace(/\r/g, '')) : [];
                if (!pat.length) return null;

                const h = pat.length;
                let w = 0;
                for (let i = 0; i < pat.length; i++) w = Math.max(w, pat[i].length);

                if (w <= 0 || h <= 0) return null;
                if (w > LIMITS.MAX_W || h > LIMITS.MAX_H) return null;
                if (w * h > LIMITS.MAX_CELLS) return null;

                const grid = pat.map(line => line.padEnd(w, ' '));

                const legendRaw = isObj(raw.legend) ? raw.legend : {};
                const legend = Object.create(null);
                for (const k in legendRaw) {
                    if (!k || k.length !== 1) continue;
                    const v = legendRaw[k];
                    if (!isObj(v)) continue;

                    const tile = resolveBlockId(v.tile);
                    const wall = resolveWallId(v.wall);
                    const replace = (v.replace === 'solid' || v.replace === 'air' || v.replace === 'any') ? v.replace : 'any';
                    const chance = clamp01(asNum(v.chance, 1));

                    // tile === null → KEEP（跳过写入 tile）
                    legend[k] = { tile, wall, replace, chance };
                }

                const connectors = [];
                if (Array.isArray(raw.connectors)) {
                    for (let i = 0; i < raw.connectors.length && connectors.length < LIMITS.MAX_CONN; i++) {
                        const c = raw.connectors[i];
                        if (!isObj(c)) continue;
                        const x = clampI(asNum(c.x, 0), 0, w - 1);
                        const y = clampI(asNum(c.y, 0), 0, h - 1);
                        const dir = asStr(c.dir, 'right');
                        const len = clampI(asNum(c.len, 10), 1, 64);
                        const carve = !!c.carve;
                        const wall = resolveWallId(c.wall);
                        connectors.push({ x, y, dir, len, carve, wall });
                    }
                }

                return { id, tags, weight, depth, placement: { mode, minSolidRatio, defaultWall }, anchor, w, h, grid, legend, connectors };
            }

            class StructureLibrary {
                constructor() {
                    this._descs = [];
                    this._loaded = false;
                    this._lastError = '';
                }
                count() { return this._descs.length; }
                lastError() { return this._lastError; }

                clear() {
                    this._descs.length = 0;
                    this._loaded = true;
                    this._lastError = '';
                }

                loadFromArray(arr, { replace = false } = {}) {
                    if (!Array.isArray(arr)) return { ok: false, added: 0, error: 'not_array' };
                    if (replace) this._descs.length = 0;

                    let added = 0;
                    for (let i = 0; i < arr.length && this._descs.length < LIMITS.MAX_DESC; i++) {
                        const desc = normalizeDescriptor(arr[i], i);
                        if (!desc) continue;
                        this._descs.push(desc);
                        added++;
                    }
                    this._loaded = true;
                    this._lastError = '';
                    return { ok: true, added };
                }

                loadFromJSON(json, { replace = false } = {}) {
                    try {
                        const arr = typeof json === 'string' ? JSON.parse(json) : json;
                        return this.loadFromArray(arr, { replace });
                    } catch (e) {
                        this._lastError = String(e && e.message ? e.message : e);
                        return { ok: false, added: 0, error: this._lastError };
                    }
                }

                ensureLoaded() {
                    if (this._loaded) return;

                    // 1) localStorage 覆盖
                    const ls = (() => { try { return localStorage.getItem(LS_KEY); } catch { return null; } })();
                    if (ls) {
                        const r = this.loadFromJSON(ls, { replace: true });
                        if (r.ok && this._descs.length) { this._loaded = true; return; }
                    }

                    // 2) 内嵌 JSON（默认库）
                    const el = document.getElementById('tu-structures-json');
                    if (el && el.textContent) {
                        const r = this.loadFromJSON(el.textContent, { replace: true });
                        if (r.ok) { this._loaded = true; return; }
                    }

                    // 3) 兜底：空库
                    this._loaded = true;
                }

                // tags: string | string[]
                pick(depthNorm, tags) {
                    this.ensureLoaded();
                    if (!this._descs.length) return null;

                    const dn = clamp01(asNum(depthNorm, 0.5));
                    const tagList = Array.isArray(tags) ? tags : (tags ? [tags] : []);
                    const filtered = [];

                    for (let i = 0; i < this._descs.length; i++) {
                        const d = this._descs[i];
                        if (dn < d.depth[0] || dn > d.depth[1]) continue;
                        if (tagList.length) {
                            let ok = false;
                            for (let t = 0; t < tagList.length; t++) {
                                if (d.tags.includes(tagList[t])) { ok = true; break; }
                            }
                            if (!ok) continue;
                        }
                        filtered.push(d);
                    }
                    if (!filtered.length) return null;

                    let total = 0;
                    for (let i = 0; i < filtered.length; i++) total += filtered[i].weight;

                    let r = Math.random() * total;
                    for (let i = 0; i < filtered.length; i++) {
                        r -= filtered[i].weight;
                        if (r <= 0) return filtered[i];
                    }
                    return filtered[filtered.length - 1];
                }

                exportJSON() {
                    // 仅导出可序列化的“原型信息”（pattern/grid 会被保留为数组）
                    this.ensureLoaded();
                    return JSON.stringify(this._descs.map(d => ({
                        id: d.id, tags: d.tags, weight: d.weight, depth: d.depth,
                        anchor: d.anchor, placement: d.placement,
                        pattern: d.grid, legend: d.legend, connectors: d.connectors
                    })), null, 2);
                }
            }

            TU.Structures = TU.Structures || new StructureLibrary();

            // 便捷 API：开发者可在控制台/自定义 UI 中调用
            TU.loadStructureJSON = (jsonString) => {
                try { localStorage.setItem(LS_KEY, jsonString); } catch { }
                const r = TU.Structures.loadFromJSON(jsonString, { replace: true });
                return r;
            };
            TU.clearStructureJSON = () => { try { localStorage.removeItem(LS_KEY); } catch { } TU.Structures.clear(); TU.Structures.ensureLoaded(); };

            // 提前加载一次（避免首次生成时 parse 卡顿）
            try { TU.Structures.ensureLoaded(); } catch { }
        })();

        class WorldGenerator {
            constructor(w, h, seed) {
                this.w = w;
                this.h = h;
                this.seed = seed;
                this.noise = new NoiseGenerator(seed);
                this.biomeNoise = new NoiseGenerator(seed + 1000);
                this.caveNoise = new NoiseGenerator(seed + 2000);
                this.oreNoise = new NoiseGenerator(seed + 3000);
                this.structureNoise = new NoiseGenerator(seed + 4000);
            }

            async generate(progress) {
                const tiles = Array.from({ length: this.w }, () => new Uint8Array(this.h));
                const walls = Array.from({ length: this.w }, () => new Uint8Array(this.h));
                const light = Array.from({ length: this.w }, () => new Uint8Array(this.h));

                const steps = [
                    ['✨ 编织地形...', () => this._terrain(tiles, walls)],
                    ['🏔️ 生成山脉峡谷...', () => this._specialTerrain(tiles, walls)],
                    ['🕳️ 雕刻洞穴...', () => this._caves(tiles, walls)],
                    ['🌊 创造湖泊...', () => this._lakes(tiles)],
                    ['💎 埋藏宝藏...', () => this._ores(tiles)],
                    ['🌿 种植生命...', () => this._vegetation(tiles)],
                    ['🍄 地下生态...', () => this._undergroundLife(tiles, walls)],
                    ['🏠 建造遗迹...', () => this._structures(tiles, walls)],
                    ['🏰 隐秘地牢...', () => this._dungeons(tiles, walls)],
                    ['💫 点亮世界...', () => this._lighting(tiles, light)]
                ];

                for (let i = 0; i < steps.length; i++) {
                    progress(steps[i][0], (i / steps.length) * 100);
                    steps[i][1]();
                    await new Promise(r => setTimeout(r, 30));
                }

                progress('🎮 准备就绪!', 100);
                return { tiles, walls, light, w: this.w, h: this.h };
            }

            _biome(x) {
                const v = this.biomeNoise.fbm(x * 0.003, 0, 4);
                const v2 = this.biomeNoise.fbm(x * 0.008 + 500, 100, 3);

                if (v < -0.35) return 'tundra';
                if (v < -0.15) return 'snow';
                if (v < 0.05) return 'forest';
                if (v < 0.2) return 'plains';
                if (v < 0.35) return v2 > 0 ? 'cherry' : 'bamboo';
                if (v < 0.55) return 'jungle';
                if (v < 0.7) return 'savanna';
                return v2 > 0.2 ? 'red_desert' : 'desert';
            }

            _subBiome(x, y) {
                const v = this.biomeNoise.fbm(x * 0.02, y * 0.02, 3);
                if (y > this.h * 0.5 && y < this.h * 0.7) {
                    if (v > 0.4) return 'mushroom_cave';
                    if (v < -0.4) return 'crystal_cave';
                }
                if (y > this.h * 0.65 && y < this.h * 0.85) {
                    if (v > 0.3) return 'lush_cave';
                    if (v < -0.3) return 'ice_cave';
                }
                return 'normal';
            }

            _terrain(tiles, walls) {
                const surfY = Math.floor(this.h * CONFIG.SURFACE_LEVEL);

                for (let x = 0; x < this.w; x++) {
                    const biome = this._biome(x);

                    // 更复杂的地形高度
                    let heightMod = this.noise.fbm(x * 0.008, 0, 6) * 25;
                    heightMod += this.noise.fbm(x * 0.02, 0, 4) * 8;
                    heightMod += this.noise.fbm(x * 0.05, 0, 2) * 3;

                    // 生物群系影响高度
                    if (biome === 'tundra' || biome === 'snow') heightMod += 10;

// ═══════════════════════════════════════════════════════════════════════
        const WALL_COLORS = ['#2b2f3a', '#353b48', '#2d3436', '#1e272e'];
        const PARALLAX_LAYERS = [
            // 更精致的多层山脉（根据昼夜自动换色）
            {
                p: 0.05, y: 260, amp: 145, freq: 0.0019, detail: 0.0065, sharp: 1.60, seed: 17,
                snow: 1, snowLine: 0.74,
                palette: {
                    night: ['#070a18', '#111a33'],
                    dawn: ['#20122f', '#3a1f48'],
                    day: ['#b7d4f4', '#7a9cc2'],
                    dusk: ['#1c1430', '#3b2953']
                }
            },
            {
                p: 0.10, y: 215, amp: 120, freq: 0.0025, detail: 0.0078, sharp: 1.45, seed: 33,
                snow: 1, snowLine: 0.76,
                palette: {
                    night: ['#0b1024', '#18284a'],
                    dawn: ['#2a1430', '#5a2a3f'],
                    day: ['#9cc0e0', '#5f86b5'],
                    dusk: ['#22193f', '#5a3b6d']
                }
            },
            {
                p: 0.18, y: 165, amp: 105, freq: 0.0034, detail: 0.0105, sharp: 1.30, seed: 57,
                snow: 0, snowLine: 0.0,
                palette: {
                    night: ['#111c2c', '#243a4e'],
                    dawn: ['#3a2340', '#7a3b4b'],
                    day: ['#7db6c9', '#3d6f86'],
                    dusk: ['#2b2447', '#7a4b6d']
                }
            },
            {
                p: 0.30, y: 110, amp: 90, freq: 0.0046, detail: 0.0135, sharp: 1.18, seed: 89,
                snow: 0, snowLine: 0.0,
                palette: {
                    night: ['#162a2f', '#2f4a45'],
                    dawn: ['#3a2f3c', '#8a4a4a'],
                    day: ['#5fa39b', '#2f6b5f'],
                    dusk: ['#2a2f47', '#6a5a6d']
                }
            },
            {
                p: 0.45, y: 65, amp: 70, freq: 0.0060, detail: 0.0180, sharp: 1.10, seed: 123,
                snow: 0, snowLine: 0.0,
                palette: {
                    night: ['#1b2a2a', '#3a4a3f'],
                    dawn: ['#3a2a2a', '#7a3a2f'],
                    day: ['#4f8a4f', '#2e5f35'],
                    dusk: ['#2a2a3a', '#4a3a3f']
                }
            }
        ];

        // ═══════════════════════════════════════════════════════════════════════
        //                    Parallax Mountains (重绘美化版)
        //   目标：更像“层叠远山 + 空气透视 + 细节脊线”，替代原本的正弦波山丘
        // ═══════════════════════════════════════════════════════════════════════

        const _PX = (() => {
            // 快速 1D 噪声（整数 hash + smoothstep 插值），足够做山脊轮廓且很轻量。
            const hash = (n) => {
                n = (n << 13) ^ n;
                return 1.0 - (((n * (n * n * 15731 + 789221) + 1376312589) & 0x7fffffff) / 1073741824.0);
            };

            const smooth = (t) => t * t * (3 - 2 * t);

            const noise1 = (x, seed) => {
                const i = Math.floor(x);
                const f = x - i;
                const u = smooth(f);
                const a = hash(((i + seed) | 0));
                const b = hash(((i + 1 + seed) | 0));
                return a + (b - a) * u; // -1..1
            };

            const fbm = (x, seed, oct = 4) => {
                let v = 0;
                let amp = 0.55;
                let freq = 1;
                for (let o = 0; o < oct; o++) {
                    v += amp * noise1(x * freq, seed + o * 101);
                    freq *= 2;
                    amp *= 0.5;
                }
                return v; // ~[-1,1]
            };

            // ridged fbm：更“尖”的山脊
            const ridged = (x, seed, oct = 4) => {
                let v = 0;
                let amp = 0.65;
                let freq = 1;
                for (let o = 0; o < oct; o++) {
                    let n = noise1(x * freq, seed + o * 131);
                    n = 1 - Math.abs(n);
                    v += (n * n) * amp;
                    freq *= 2;
                    amp *= 0.55;
                }
                return v; // ~[0,1]
            };

            return { fbm, ridged };
        })();

        function renderParallaxMountains(renderer, cam, time = 0.5) {
            const ctx = renderer.ctx;
            const w = (renderer.w | 0);
            const h = (renderer.h | 0);
            if (!ctx || w <= 0 || h <= 0) return;

            // 可选：用户主动关闭“背景墙山脉”或性能管理器临时禁用
            try {
                const gs = window.GAME_SETTINGS || {};
                if (gs.bgMountains === false) return;
                if (gs.__bgMountainsEffective === false) return;
            } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }

            // ───────────────────────── Static helpers（只初始化一次） ─────────────────────────
            const PM = renderParallaxMountains.__PM || (renderParallaxMountains.__PM = (() => {
                const CHUNK_W = 512;   // 山脉“横向缓存块”宽度（px）
                const OVERLAP = 64;    // 两侧重叠，避免 chunk 拼接处的描边断裂
                const PAD_CHUNKS = 2;  // 视野外多缓存几个 chunk，减少移动时抖动/瞬时生成

                const makeCanvas = (cw, ch) => {
                    let c = null;
                    // OffscreenCanvas：更快且不进 DOM（不支持会回退）
                    if (typeof OffscreenCanvas !== 'undefined') {
                        try { c = new OffscreenCanvas(cw, ch); } catch (_) { c = null; }
                    }
                    if (!c) {
                        c = document.createElement('canvas');
                    }
                    // 无论 OffscreenCanvas / Canvas 都支持 width/height
                    c.width = cw;
                    c.height = ch;
                    return c;
                };

                const getCtx = (c) => {
                    try { return c.getContext('2d', { alpha: true }); } catch (e) {
                        try { return c.getContext('2d', { willReadFrequently: true }); } catch (_) { return null; }
                    }
                };

                return { CHUNK_W, OVERLAP, PAD_CHUNKS, makeCanvas, getCtx };
            })());

            const low = !!renderer.lowPower;
            const step = low ? 24 : 12;
            const layers = low ? PARALLAX_LAYERS.slice(0, 3) : PARALLAX_LAYERS;

            // ── Mountain Rendering Patch v2: deterministic theme derivation ──
            // Always derive the theme directly from the time value, never from
            // renderer._getSkyBucket which has multiple conflicting implementations
            // (class returns t*100, patch returns 0-3). This guarantees theme
            // is always correct regardless of which _getSkyBucket is active.
            const theme = (time < 0.2) ? 'night'
                        : (time < 0.3) ? 'dawn'
                        : (time < 0.7) ? 'day'
                        : (time < 0.8) ? 'dusk'
                        : 'night';

            // ───────────────────────── Cache（按主题/分辨率/低功耗重建） ─────────────────────────
            const cacheKey = theme + '|' + h + '|' + (low ? 1 : 0) + '|' + step + '|' + layers.length;
            let cache = renderer._parallaxMountainCache;
            if (!cache || cache.key !== cacheKey) {
                cache = renderer._parallaxMountainCache = {
                    key: cacheKey,
                    theme,
                    h,
                    low,
                    step,
                    chunkW: PM.CHUNK_W,
                    over: PM.OVERLAP,
                    pad: PM.PAD_CHUNKS,
                    layerMaps: Array.from({ length: layers.length }, () => new Map()),
                    fogKey: '',
                    fogGrad: null
                };
            } else {
                // 保险：层数变化时补齐/裁剪 map
                while (cache.layerMaps.length < layers.length) cache.layerMaps.push(new Map());
                if (cache.layerMaps.length > layers.length) cache.layerMaps.length = layers.length;
            }

            const ridgeStroke = (theme === 'day') ? 'rgba(255,255,255,0.20)' : 'rgba(220,230,255,0.14)';
            const snowStroke = (theme === 'day') ? 'rgba(255,255,255,0.75)' : 'rgba(220,230,255,0.55)';

            const chunkW = cache.chunkW;
            const over = cache.over;
            const fullW = chunkW + over * 2;

            // chunk 构建：只在“第一次进入视野”时生成（大幅减少每帧噪声/路径计算）
            const buildChunk = (layer, li, chunkIndex) => {
                const canvas = PM.makeCanvas(fullW, h);
                const g = PM.getCtx(canvas);
                if (!g) return { canvas };

                g.clearRect(0, 0, fullW, h);

                // 渐变填充
                const cols = (layer.palette && layer.palette[theme]) ? layer.palette[theme]
                    : (layer.palette ? layer.palette.night : ['#222', '#444']);
                const grad = g.createLinearGradient(0, h - layer.y - 160, 0, h);
                grad.addColorStop(0, cols[0]);
                grad.addColorStop(1, cols[1]);
                g.fillStyle = grad;

                const worldStart = chunkIndex * chunkW; // “山脉空间”的起点
                const x0 = -over;
                const x1 = chunkW + over;

                // 记录点：用于脊线高光与雪线（避免二次采样）
                const pts = [];

                // 轮廓填充
                g.beginPath();
                g.moveTo(0, h + 2);

                // 采样（用 < 再补一个端点，确保拼接处严格对齐）
                for (let x = x0; x < x1; x += step) {
                    const wx = worldStart + x;
                    const r = _PX.ridged(wx * layer.freq, layer.seed);
                    const f = _PX.fbm(wx * layer.detail, layer.seed + 999);

                    const contour = 0.72 * r + 0.28 * Math.pow(r, layer.sharp || 1.2);
                    const wobble = 0.86 + 0.14 * f;
                    const hh = layer.amp * contour * wobble;

                    const y = h - layer.y - hh;
                    const cx = x + over;
                    pts.push(cx, y, hh);
                    g.lineTo(cx, y);
                }

                // 末端精确补点（x1）
                {
                    const x = x1;
                    const wx = worldStart + x;
                    const r = _PX.ridged(wx * layer.freq, layer.seed);
                    const f = _PX.fbm(wx * layer.detail, layer.seed + 999);

                    const contour = 0.72 * r + 0.28 * Math.pow(r, layer.sharp || 1.2);
                    const wobble = 0.86 + 0.14 * f;
                    const hh = layer.amp * contour * wobble;

                    const y = h - layer.y - hh;
                    const cx = x + over;
                    pts.push(cx, y, hh);
                    g.lineTo(cx, y);
                }

                g.lineTo(fullW, h + 2);
                g.closePath();
                g.fill();

                // 脊线高光（薄薄一条，增强立体感）
                g.save();
                g.globalAlpha = low ? 0.10 : (0.12 + li * 0.02);
                g.strokeStyle = ridgeStroke;
                g.lineWidth = low ? 1 : 2;
                g.lineJoin = 'round';
                g.lineCap = 'round';
                g.beginPath();
                if (pts.length >= 3) {
                    g.moveTo(pts[0], pts[1]);
                    for (let i = 3; i < pts.length; i += 3) g.lineTo(pts[i], pts[i + 1]);
                }
                g.stroke();
                g.restore();

                // 雪线（只给最远两层，避免“到处发白”）
                if (layer.snow && !low) {
                    const threshold = (layer.snowLine || 0.75) * layer.amp;
                    g.save();
                    g.globalAlpha = (theme === 'day') ? 0.22 : 0.15;
                    g.strokeStyle = snowStroke;
                    g.lineWidth = 2;
                    g.lineJoin = 'round';
                    g.lineCap = 'round';
                    g.beginPath();
                    let inSeg = false;
                    for (let i = 0; i < pts.length; i += 3) {
                        const x = pts[i];
                        const y = pts[i + 1];
                        const hh = pts[i + 2];
                        if (hh > threshold) {
                            if (!inSeg) { g.moveTo(x, y + 1); inSeg = true; }
                            else g.lineTo(x, y + 1);
                        } else {
                            inSeg = false;
                        }
                    }
                    g.stroke();
                    g.restore();
                }

                return { canvas };
            };

            // ───────────────────────── Draw（按层绘制 chunk） ─────────────────────────
            for (let li = 0; li < layers.length; li++) {
                const layer = layers[li];
                const map = cache.layerMaps[li];

                // cam.x -> “山脉空间”偏移（与旧实现保持一致）
                const camP = (cam.x || 0) * layer.p;

                // 覆盖范围：与旧版一致，左右多画一点避免边缘露底
                const startWX = camP - 80;
                const endWX = camP + w + 80;

                const first = Math.floor(startWX / chunkW);
                const last = Math.floor(endWX / chunkW);

                const keepMin = first - cache.pad;
                const keepMax = last + cache.pad;

                // 生成缺失 chunk
                for (let ci = keepMin; ci <= keepMax; ci++) {
                    if (!map.has(ci)) {
                        map.set(ci, buildChunk(layer, li, ci));
                    }
                }

                // 清理远离视野的 chunk（控制内存 + Map 遍历成本）
                for (const k of map.keys()) {
                    if (k < keepMin || k > keepMax) map.delete(k);
                }

                // 绘制可见 chunk（裁剪掉 overlap 区域，拼接处无缝）
                for (let ci = first; ci <= last; ci++) {
                    const chunk = map.get(ci);
                    if (!chunk || !chunk.canvas) continue;

                    const dx = (ci * chunkW) - camP; // chunkStart - camOffset
                    try {
                        ctx.drawImage(chunk.canvas, over, 0, chunkW, h, dx, 0, chunkW, h);
                    } catch (_) {
                        // 某些极端环境下 OffscreenCanvas.drawImage 可能失败：降级为不渲染山脉（不影响游戏）
                    }
                }
            }

            // ───────────────────────── Fog overlay（缓存渐变，避免每帧 createLinearGradient） ─────────────────────────
            const fogKey = theme + '|' + h;
            if (!cache.fogGrad || cache.fogKey !== fogKey) {
                const fog = ctx.createLinearGradient(0, h * 0.35, 0, h);
                if (theme === 'day') {
                    fog.addColorStop(0, 'rgba(255,255,255,0.00)');
                    fog.addColorStop(0.72, 'rgba(220,235,255,0.10)');
                    fog.addColorStop(1, 'rgba(200,230,255,0.14)');
                } else if (theme === 'dawn') {
                    fog.addColorStop(0, 'rgba(255,120,180,0.00)');
                    fog.addColorStop(0.72, 'rgba(255,170,140,0.06)');
                    fog.addColorStop(1, 'rgba(190,210,255,0.10)');
                } else if (theme === 'dusk') {
                    fog.addColorStop(0, 'rgba(170,140,255,0.00)');
                    fog.addColorStop(0.72, 'rgba(255,160,120,0.05)');
                    fog.addColorStop(1, 'rgba(140,170,230,0.10)');
                } else {
                    fog.addColorStop(0, 'rgba(190,210,255,0.00)');
                    fog.addColorStop(0.72, 'rgba(160,180,255,0.06)');
                    fog.addColorStop(1, 'rgba(110,140,210,0.12)');
                }
                cache.fogGrad = fog;
                cache.fogKey = fogKey;
            }

            ctx.save();
            ctx.fillStyle = cache.fogGrad;
            ctx.fillRect(0, h * 0.35, w, h);
            ctx.restore();
        }


        // ═══════════════════ 渲染批量优化 ═══════════════════
        const RenderBatcher = {
            _batches: new Map(),

            begin() {
                this._batches.clear();
            },

            add(texture, x, y, alpha = 1) {
                if (!this._batches.has(texture)) {
                    this._batches.set(texture, []);
                }
                this._batches.get(texture).push({ x, y, alpha });
            },

            render(ctx) {
                for (const [texture, positions] of this._batches) {
                    ctx.save();
                    for (const pos of positions) {
                        if (pos.alpha !== 1) {
                            ctx.globalAlpha = pos.alpha;
                        }
                        ctx.drawImage(texture, pos.x, pos.y);
                        if (pos.alpha !== 1) {
                            ctx.globalAlpha = 1;
                        }
                    }
                    ctx.restore();
                }
            }
        };

        class Renderer {
            constructor(canvas) {
                this.canvas = canvas;
                this.ctx = null;
                if (canvas && canvas.getContext) {
                    try { this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }); } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }
                    if (!this.ctx) {
                        try { this.ctx = canvas.getContext('2d', { alpha: false }); } catch (e) { if (typeof console !== 'undefined' && console.debug) console.debug('[Debug] Silently caught:', e); }
                    }
                }
                if (!this.ctx) {
                    throw new Error('Canvas 2D context 初始化失败');
                }
                this._pp = {
                    canvas: document.createElement('canvas'),
                    ctx: null,
                    noise: document.createElement('canvas'),
                    nctx: null,
                    seed: 0,
                    _bloom: null
                };
                this._pp.ctx = this._pp.canvas.getContext('2d', { alpha: false });
                this._pp.nctx = this._pp.noise.getContext('2d', { alpha: true });
                this.textures = new TextureGenerator();
                this.enableGlow = true;
                this.lowPower = false;
                this.resolutionScale = 1;

                // Sprint Blur Props
                this._speedBlurAmt = 0;
                this._speedBlurDirX = 1;
                this._speedBlurBuf = null;

                // Caches
                this._tileBuckets = null;
                this._texArr = null;

                this.resize();
                this._resizeRAF = 0;
                this._resizeRafCb = this._resizeRafCb || (() => {
                    this._resizeRAF = 0;
                    this.resize();
                });
                this._onResize = this._onResize || (() => {
                    if (this._resizeRAF) return;
                    this._resizeRAF = requestAnimationFrame(this._resizeRafCb);
                });
                window.addEventListener('resize', this._onResize, { passive: true });
                window.addEventListener('orientationchange', this._onResize, { passive: true });
            }

            resize() {
                const gs = (window.GAME_SETTINGS || {});
                const effCap = (gs && typeof gs.__dprCapEffective === 'number') ? gs.__dprCapEffective : null;
                const dprCap = (effCap && effCap > 0) ? effCap : ((gs && gs.dprCap) ? gs.dprCap : 2);

                // 基础 DPR（用户上限 + 设备 DPR）
                const baseDpr = Math.min(window.devicePixelRatio || 1, dprCap);

                // 动态分辨率：通过 resolutionScale 调节负载，但要避免“半像素/非整数像素映射”造成的 tile 缝闪烁
                const scale = (typeof this.resolutionScale === 'number' && isFinite(this.resolutionScale)) ? this.resolutionScale : 1;

                // 目标 DPR（先算，再做量化）
                let desiredDpr = Math.max(0.5, Math.min(3, baseDpr * scale));

                // 关键修复：把 DPR 量化到 0.25 步进（16px tile * 0.25 = 4px，能显著降低 tile 边缘采样/拼缝闪动）
                const DPR_STEP = 0.25;
                desiredDpr = Math.round(desiredDpr / DPR_STEP) * DPR_STEP;
                desiredDpr = Math.max(0.5, Math.min(3, desiredDpr));

                const wCss = window.innerWidth;
                const hCss = window.innerHeight;

                // 关键修复：先按宽度取整得到像素尺寸，再反算“真实 DPR”，并用同一个 DPR 推导高度
                // 这样 setTransform 与 canvas 实际像素比例严格一致，避免每次 resize 的四舍五入误差引起的网格线闪动
                const wPx = Math.max(1, Math.round(wCss * desiredDpr));
                const dprActual = wPx / Math.max(1, wCss);
                const hPx = Math.max(1, Math.round(hCss * dprActual));

                // 史诗级优化：避免重复 resize 触发导致的 canvas 反复重分配（极容易引发卡顿/闪黑）
                if (this.canvas.width === wPx && this.canvas.height === hPx && this.w === wCss && this.h === hCss && Math.abs((this.dpr || 0) - dprActual) < 1e-6) {
                    return;
                }

                this.dpr = dprActual;

                // 画布内部像素缩放（动态分辨率）：不影响 UI 布局，只影响渲染负载
                this.canvas.width = wPx;
                this.canvas.height = hPx;
                this.canvas.style.width = wCss + 'px';
                this.canvas.style.height = hCss + 'px';

                // PostFX 缓冲区尺寸跟随主画布（像素级）
                if (this._pp && this._pp.canvas) {
                    this._pp.canvas.width = this.canvas.width;
                    this._pp.canvas.height = this.canvas.height;
                    // 噪点纹理固定较小尺寸，按需重建
                    const n = this._pp.noise;
                    const nSize = 256;
                    if (n.width !== nSize || n.height !== nSize) {
                        n.width = nSize; n.height = nSize;
                        this._pp.seed = 0;
                    }
                }

                // 用真实 DPR 做变换（与实际像素尺寸一致）
                this.ctx.setTransform(dprActual, 0, 0, dprActual, 0, 0);
                this.ctx.imageSmoothingEnabled = false;

                // w/h 仍以 CSS 像素作为世界视窗单位
                this.w = wCss;
                this.h = hCss;
            }

            setResolutionScale(scale01) {
                const s = Math.max(0.5, Math.min(1, Number(scale01) || 1));
                if (Math.abs((this.resolutionScale || 1) - s) < 0.001) return;
                this.resolutionScale = s;
                this.resize();
            }

            clear() {
                this.ctx.fillStyle = '#000';
                this.ctx.fillRect(0, 0, this.w, this.h);
            }

            renderSky(cam, time) {
                const ctx = this.ctx;
                // Ultra Visual FX v3 Sky Logic
                const kfs = this._skyKeyframes || (this._skyKeyframes = [
                    { t: 0.00, c: ['#0c0c1e', '#1a1a2e', '#16213e'] },
                    { t: 0.22, c: ['#0c0c1e', '#1a1a2e', '#16213e'] },
                    { t: 0.30, c: ['#1a1a2e', '#4a1942', '#ff6b6b'] },
                    { t: 0.36, c: ['#74b9ff', '#81ecec', '#dfe6e9'] },
                    { t: 0.64, c: ['#74b9ff', '#81ecec', '#dfe6e9'] },
                    { t: 0.72, c: ['#6c5ce7', '#fd79a8', '#ffeaa7'] },
                    { t: 0.78, c: ['#0c0c1e', '#1a1a2e', '#16213e'] },
                    { t: 1.00, c: ['#0c0c1e', '#1a1a2e', '#16213e'] }
                ]);

                let i = 0;
                while (i < kfs.length - 2 && time >= kfs[i + 1].t) i++;
                const k0 = kfs[i], k1 = kfs[i + 1];
                const u = (k1.t === k0.t) ? 0 : Math.max(0, Math.min(1, (time - k0.t) / (k1.t - k0.t)));
                const eased = u * u * (3 - 2 * u); // smoothstep
                const colors = k0.c.map((c, idx) => Utils.lerpColor(c, k1.c[idx], eased));

                const grad = ctx.createLinearGradient(0, 0, 0, this.h * 0.75);
                grad.addColorStop(0, colors[0]);
                grad.addColorStop(0.5, colors[1]);
                grad.addColorStop(1, colors[2]);
                ctx.fillStyle = grad;
                ctx.fillRect(0, 0, this.w, this.h);

                const night = Utils.nightFactor(time);
                // Stars
                if (night > 0.01) {
                    ctx.globalAlpha = night * 0.85;
                    if (!this._starCanvas) {
                        this._starCanvas = document.createElement('canvas');
                        this._starCanvas.width = this.w;
                        this._starCanvas.height = this.h * 0.6;
                        const sctx = this._starCanvas.getContext('2d');
                        for (let j = 0; j < 120; j++) {
                            const sx = Math.random() * this.w;
                            const sy = Math.random() * this.h * 0.5;
                            const size = Math.random() * 1.5 + 0.5;
                            sctx.fillStyle = '#fff';
                            sctx.beginPath();
                            sctx.arc(sx, sy, size, 0, Math.PI * 2);
                            sctx.fill();
                        }
                    }
                    if (this._starCanvas.width !== this.w) { this._starCanvas = null; } // dumb resize check
                    else ctx.drawImage(this._starCanvas, 0, 0);
                    ctx.globalAlpha = 1;
                }

                // Sun/Moon
                const cx = this.w * ((time + 0.25) % 1);
                const cy = this.h * 0.15 + Math.sin(((time + 0.25) % 1) * Math.PI) * (-this.h * 0.1);

                if (time > 0.2 && time < 0.8) {
                    // Sun
                    const sunGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 50);
                    sunGlow.addColorStop(0, 'rgba(255, 255, 220, 0.9)');
                    sunGlow.addColorStop(0.3, 'rgba(255, 240, 150, 0.4)');
                    sunGlow.addColorStop(1, 'rgba(255, 200, 50, 0)');
                    ctx.fillStyle = sunGlow;
                    ctx.beginPath(); ctx.arc(cx, cy, 50, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = '#fff';
                    ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill();
                } else {
                    // Moon
                    ctx.fillStyle = '#f0f0f5';
                    ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = '#d0d0d8';
                    ctx.beginPath(); ctx.arc(cx - 6, cy - 4, 5, 0, Math.PI * 2); ctx.fill();
                    ctx.beginPath(); ctx.arc(cx + 8, cy + 6, 4, 0, Math.PI * 2); ctx.fill();
                }

                // --- TU Mount Fix Logic (DISABLED) ---
                // Mountains are now drawn from a single authoritative call site in
                // Game.prototype.render (see "Mountain Rendering Patch v2" below).
                // Drawing them inside renderSky caused double-draws, cache
                // interference, and desync with the sky/lighting system.
            }

            renderParallax(cam, time = 0.5) {
                renderParallaxMountains(this, cam, time);
            }

            renderWorld(world, cam, time) {
                if (!world || !world.tiles || !world.light) return;

                const ctx = this.ctx;
                const ts = CONFIG.TILE_SIZE;
                const startX = Math.max(0, ((cam.x / ts) | 0) - 1);
                const startY = Math.max(0, ((cam.y / ts) | 0) - 1);
                const endX = Math.min(world.w - 1, startX + ((this.w / ts) | 0) + 3);
                const endY = Math.min(world.h - 1, startY + ((this.h / ts) | 0) + 3);
                const camCeilX = Math.ceil(cam.x);
                const camCeilY = Math.ceil(cam.y);
                const lut = window.BLOCK_LIGHT_LUT;
                if (!lut) return;

                // Prepare Bucket
                const bucket = this._getBucketState();
                bucket.reset();
                const texArr = this._ensureTexArray();

                const tiles = world.tiles;
                const light = world.light;
                const BL = window.BLOCK_LIGHT;
                const AIR = (window.BLOCK && window.BLOCK.AIR) || 0;

                // Fill buckets
                // Check for flatified world (optimization)
                if (world.tilesFlat && world.lightFlat && world.tilesFlat.length === world.w * world.h) {
                    const H = world.h | 0;
                    const tf = world.tilesFlat;
                    const lf = world.lightFlat;
                    for (let x = startX; x <= endX; x++) {
                        const base = x * H;
                        for (let y = startY; y <= endY; y++) {
                            const idx = base + y;
                            const block = tf[idx] | 0;
                            if (block === AIR) continue;

                            const px = x * ts - camCeilX;
                            const py = y * ts - camCeilY;
                            const pp = ((px & 0xffff) << 16) | (py & 0xffff);

                            const bl = BL[block] | 0;
                            if (bl > 5) {
                                if (bucket.glowLists[block].length === 0) bucket.glowKeys.push(block);
                                bucket.glowLists[block].push(pp);
                            }

                            const lv = lf[idx] & 255;
                            const a = lut[lv];
                            if (a) {
                                if (bucket.darkLists[lv].length === 0) bucket.darkKeys.push(lv);
                                bucket.darkLists[lv].push(pp);
                            }
                        }
                    }
                } else {
                    // Legacy array of arrays
                    for (let x = startX; x <= endX; x++) {
                        const colT = tiles[x];
                        const colL = light[x];
                        for (let y = startY; y <= endY; y++) {
                            const block = colT[y] | 0;
                            if (block === AIR) continue;

                            const px = x * ts - camCeilX;
                            const py = y * ts - camCeilY;
                            const pp = ((px & 0xffff) << 16) | (py & 0xffff);

                            const bl = BL[block] | 0;
                            if (bl > 5) {
                                if (bucket.glowLists[block].length === 0) bucket.glowKeys.push(block);
                                bucket.glowLists[block].push(pp);
                            }
                            const lv = colL[y] & 255;
                            const a = lut[lv];
                            if (a) {
                                if (bucket.darkLists[lv].length === 0) bucket.darkKeys.push(lv);
                                bucket.darkLists[lv].push(pp);
                            }
                        }
                    }
                }

                // Render Glow Tiles
                if (this.enableGlow) {
                    ctx.shadowBlur = 0; // optimized handling inside loop? no, batch shadow change
                    // Group by block to share shadow color
                    for (let i = 0; i < bucket.glowKeys.length; i++) {
                        const bid = bucket.glowKeys[i];
                        const list = bucket.glowLists[bid];
                        const tex = texArr ? texArr[bid] : this.textures.get(bid);
                        if (!tex) continue;

                        const color = BLOCK_COLOR[bid] || '#fff';
                        const bl = BL[bid];
                        ctx.shadowColor = color;
                        ctx.shadowBlur = bl * 2;

                        for (let j = 0; j < list.length; j++) {
                            const p = list[j];
                            ctx.drawImage(tex, (p >> 16) & 0xffff, p & 0xffff);
                        }
                    }
                    ctx.shadowBlur = 0;
                } else {
                    // No glow, just draw
                    for (let i = 0; i < bucket.glowKeys.length; i++) {
                        const bid = bucket.glowKeys[i];
                        const list = bucket.glowLists[bid];
                        const tex = texArr ? texArr[bid] : this.textures.get(bid);
                        if (!tex) continue;
                        for (let j = 0; j < list.length; j++) {
                            const p = list[j];
                            ctx.drawImage(tex, (p >> 16) & 0xffff, p & 0xffff);
                        }
                    }
                }

                // Render Dark Mask
                ctx.fillStyle = '#000';
                bucket.darkKeys.sort((a, b) => a - b);
                for (let i = 0; i < bucket.darkKeys.length; i++) {
                    const lv = bucket.darkKeys[i];
                    const list = bucket.darkLists[lv];
                    ctx.globalAlpha = lut[lv];
                    ctx.beginPath();
                    for (let j = 0; j < list.length; j++) {
                        const p = list[j];
                        ctx.rect((p >> 16) & 0xffff, p & 0xffff, ts, ts);
                    }
                    ctx.fill();
                }
                ctx.globalAlpha = 1;
            }

            renderHighlight(tx, ty, cam, inRange) {
                const ctx = this.ctx;
                const ts = CONFIG.TILE_SIZE;
                const sx = tx * ts - Math.ceil(cam.x);
                const sy = ty * ts - Math.ceil(cam.y);

                if (inRange) {
                    // 发光选框
                    ctx.shadowColor = '#ffeaa7';
                    ctx.shadowBlur = 15;
                    ctx.strokeStyle = 'rgba(255, 234, 167, 0.9)';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(sx, sy, ts, ts);
                    ctx.shadowBlur = 0;

                    ctx.fillStyle = 'rgba(255, 234, 167, 0.15)';
                    ctx.fillRect(sx, sy, ts, ts);
                } else {
                    ctx.strokeStyle = 'rgba(255, 100, 100, 0.4)';
                    ctx.lineWidth = 1;
                    ctx.strokeRect(sx, sy, ts, ts);
                }
            }

            // Unified Post Process (incorporating Sprint Blur and Ultra Visuals)
            applyPostFX(time, depth01, reducedMotion) {
                // 1. Sprint Blur (Speed Lines)
                const amtRaw = (typeof this._speedBlurAmt === 'number') ? this._speedBlurAmt : 0;
                const amt = Math.max(0, Math.min(1, amtRaw));

                if (!reducedMotion && amt > 0.04) {
                    try {
                        const canvas = this.canvas;
                        const wPx = canvas.width | 0;
                        const hPx = canvas.height | 0;

                        let buf = this._speedBlurBuf;
                        if (!buf) {
                            const c = document.createElement('canvas');
                            const ctx = c.getContext('2d', { alpha: false });
                            buf = this._speedBlurBuf = { c, ctx };
                        }
                        if (buf.c.width !== wPx || buf.c.height !== hPx) {
                            buf.c.width = wPx;
                            buf.c.height = hPx;
                        }

                        const bctx = buf.ctx;
                        bctx.setTransform(1, 0, 0, 1, 0, 0);
                        bctx.globalCompositeOperation = 'copy';
                        bctx.globalAlpha = 1;

                        // Directional blur simulation
                        const blurPx = Math.min(2.6, 0.7 + amt * 1.4);
                        bctx.filter = `blur(${blurPx.toFixed(2)}px)`;
                        bctx.drawImage(canvas, 0, 0);
                        bctx.filter = 'none';

                        const ctx = this.ctx;
                        ctx.save();
                        ctx.setTransform(1, 0, 0, 1, 0, 0);

                        const dir = (this._speedBlurDirX === -1) ? -1 : 1;
                        const off = (-dir) * Math.min(18, (4 + amt * 11));

                        ctx.globalCompositeOperation = 'screen';
                        ctx.globalAlpha = Math.min(0.22, 0.06 + amt * 0.14);
                        ctx.drawImage(buf.c, off, 0);

                        ctx.globalAlpha = Math.min(0.18, 0.04 + amt * 0.10);
                        ctx.drawImage(buf.c, off * 0.5, 0);
                        ctx.restore();
                    } catch (_) { }
                }

                // 2. Ultra Visual FX Logic
                const gs = (window.GAME_SETTINGS || {});
                let mode = (typeof gs.__postFxModeEffective === 'number') ? gs.__postFxModeEffective : Number(gs.postFxMode);
                if (!Number.isFinite(mode)) mode = 2;
                if (mode <= 0) return;
                if (this.lowPower && mode > 1) mode = 1;

                const ctx = this.ctx;
                const canvas = this.canvas;
                const dpr = this.dpr || 1;
                const wPx = canvas.width;
                const hPx = canvas.height;

                const night = Utils.nightFactor(time);
                const dusk = Math.max(0, 1 - Math.abs(time - 0.72) / 0.08);
                const dawn = Math.max(0, 1 - Math.abs(time - 0.34) / 0.08);
                const warm = Utils.clamp(dawn * 0.9 + dusk * 1.1, 0, 1);
                const cool = Utils.clamp(night * 0.9, 0, 1);

                const d = Utils.clamp(depth01 || 0, 0, 1);
                const underground = Utils.smoothstep(0.22, 0.62, d);

                ctx.save();
                ctx.setTransform(1, 0, 0, 1, 0, 0);

                // A) Mode 2: Bloom
                if (mode >= 2) {
                    const pp = this._pp;
                    if (pp && pp.canvas && pp.ctx) {
                        const bctx = pp.ctx;
                        bctx.setTransform(1, 0, 0, 1, 0, 0);
                        bctx.globalCompositeOperation = 'copy';
                        bctx.filter = 'none';
                        bctx.globalAlpha = 1;
                        bctx.drawImage(canvas, 0, 0);

                        // Grading
                        const contrast = 1.05 + warm * 0.03 + night * 0.06 + underground * 0.03;
                        const saturate = 1.07 + warm * 0.05 + cool * 0.03 - underground * 0.05;
                        const brightness = 1.01 + warm * 0.015 - cool * 0.008 - underground * 0.015;

                        ctx.globalCompositeOperation = 'copy';
                        ctx.filter = `contrast(${contrast.toFixed(3)}) saturate(${saturate.toFixed(3)}) brightness(${brightness.toFixed(3)})`;
                        ctx.drawImage(pp.canvas, 0, 0);
                        ctx.filter = 'none';

                        // Bloom
                        // (simplified for conciseness, assuming similar logic to v3)
                        const bloomBase = 0.33 + night * 0.10 + underground * 0.06;
                        const blur1 = Math.max(1, Math.round(2.5 * dpr));

                        ctx.globalCompositeOperation = 'screen';
                        ctx.filter = `blur(${blur1}px) brightness(1.2)`;
                        ctx.globalAlpha = bloomBase;
                        ctx.drawImage(pp.canvas, 0, 0);

                        ctx.filter = 'none';
                        ctx.globalCompositeOperation = 'source-over';
                        ctx.globalAlpha = 1;
                    }
                }

                // B) Fog, Vignette, Grain (simplified)
                const fogAmt = Utils.smoothstep(0.18, 0.62, d) * (0.60 + night * 0.25);
                if (fogAmt > 0) {
                    const fog = ctx.createLinearGradient(0, hPx * 0.4, 0, hPx);
                    fog.addColorStop(0, 'rgba(30,20,50,0)');
                    fog.addColorStop(1, `rgba(30,20,50,${(0.25 * fogAmt).toFixed(2)})`);
                    ctx.globalCompositeOperation = 'source-over';
                    ctx.fillStyle = fog;
                    ctx.fillRect(0, 0, wPx, hPx);
                }

                const vig = (0.2 + night * 0.2) * (mode === 1 ? 0.9 : 1);
                if (vig > 0.01) {
                    // simplified vignette
                    const vg = ctx.createRadialGradient(wPx / 2, hPx / 2, wPx * 0.3, wPx / 2, hPx / 2, wPx * 0.8);
                    vg.addColorStop(0, 'rgba(0,0,0,0)');
                    vg.addColorStop(1, `rgba(0,0,0,${vig.toFixed(2)})`);
                    ctx.fillStyle = vg;
                    ctx.fillRect(0, 0, wPx, hPx);
                }

                ctx.restore();
            }

            postProcess(time = 0.5) {
                this.applyPostFX(time, 0, false);
            }

            // --- Helper Methods (Consolidated from patches) ---

            renderBackgroundCached(cam, time, drawParallax = true) {
                // ── Mountain Rendering Patch v2 ──
                // This method now ONLY caches the sky gradient + celestial bodies.
                // Mountains are drawn exclusively by Game.prototype.render after
                // this method returns, eliminating double-draw and cache-desync bugs.
                this._ensureBgCache();
                const bg = this._bgCache;
                if (!bg || !bg.canvas || !bg.ctx) {
                    this.renderSky(cam, time);
                    // Mountains intentionally NOT drawn here; Game.render handles them.
                    return;
                }

                this._resizeBgCache();

                const now = performance.now();
                const dt = now - (bg.lastAt || 0);
                const refreshInterval = this.lowPower ? 4600 : 750;
                const t = (typeof time === 'number' && isFinite(time)) ? time : (bg.lastTime || 0);

                // Check triggers
                const bucket = this._getSkyBucket(t);
                const bucketChanged = (bucket !== bg.lastBucket);
                const skyKey = this._getSkyKey(t, bucket);
                const skyKeyChanged = (skyKey != null && skyKey !== bg.lastSkyKey);
                const timeChanged = Math.abs(t - (bg.lastTime || 0)) > (this.lowPower ? 0.018 : 0.01);
                const needUpdate = !!bg.dirty || bucketChanged || skyKeyChanged || (dt >= refreshInterval && timeChanged);

                if (needUpdate) {
                    bg.dirty = false;
                    bg.lastAt = now;
                    bg.lastTime = t;
                    bg.lastBucket = bucket;
                    bg.lastSkyKey = skyKey;

                    const origCtx = this.ctx;
                    this.ctx = bg.ctx;
                    this._bgCacheDrawing = true;
                    try {
                        bg.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
                        bg.ctx.imageSmoothingEnabled = false;
                        bg.ctx.clearRect(0, 0, this.w, this.h);
                        this.renderSky(cam, t); // Only sky, not parallax
                    } finally {
                        this._bgCacheDrawing = false;
                        this.ctx = origCtx;
                    }
                }

                this.ctx.drawImage(bg.canvas, 0, 0, this.w, this.h);
                // Mountains intentionally NOT drawn here; Game.render handles them.
            }

            _ensureBgCache() {
                if (this._bgCache) return;
                const c = document.createElement('canvas');
                c.width = this.canvas.width;
                c.height = this.canvas.height;
                this._bgCache = {
                    canvas: c,
                    ctx: c.getContext('2d', { alpha: false }),
                    wPx: c.width,
                    hPx: c.height,
                    dirty: true
                };
            }

            _resizeBgCache() {
                const bg = this._bgCache;
                if (!bg) return;
                const w = this.canvas.width;
                const h = this.canvas.height;
                if (bg.wPx !== w || bg.hPx !== h) {
                    bg.canvas.width = w;
                    bg.canvas.height = h;
                    bg.wPx = w;
                    bg.hPx = h;
                    bg.dirty = true;
                }
            }

            _getSkyBucket(t) {
                // Simple bucket to avoid thrashing
                return (t * 100) | 0;
            }

            _getSkyKey(t, bucket) {
                // Simplified signature for sky color
                return bucket;
            }

            _ensureTexArray() {
                if (!this.textures || typeof this.textures.get !== 'function') return null;
                if (this._texArr && this._texArrMap === this.textures) return this._texArr;
                this._texArr = new Array(256).fill(null);
                try { this.textures.forEach((v, k) => { this._texArr[k & 255] = v; }); } catch (_) { }
                this._texArrMap = this.textures;
                return this._texArr;
            }

            _getBucketState() {
                if (this._tileBuckets) return this._tileBuckets;
                this._tileBuckets = {
                    glowKeys: [],
                    glowLists: new Array(256),
                    darkKeys: [],
                    darkLists: new Array(256),
                    reset() {
                        for (let i = 0; i < this.glowKeys.length; i++) this.glowLists[this.glowKeys[i]].length = 0;
                        for (let i = 0; i < this.darkKeys.length; i++) this.darkLists[this.darkKeys[i]].length = 0;
                        this.glowKeys.length = 0;
                        this.darkKeys.length = 0;
                    }
                };
                for (let i = 0; i < 256; i++) {
                    this._tileBuckets.glowLists[i] = [];
                    this._tileBuckets.darkLists[i] = [];
                }
                return this._tileBuckets;
            }
        }

        // ═══════════════════════════════════════════════════════════════════════════════
        //                                   配方数据
        // ═══════════════════════════════════════════════════════════════════════════════
        const RECIPES = [
            { out: BLOCK.PLANKS, count: 4, req: [{ id: BLOCK.LOG, count: 1 }], desc: "基础建筑材料，由原木加工而成。" },
            { out: BLOCK.TORCH, count: 4, req: [{ id: BLOCK.WOOD, count: 1 }], desc: "照亮黑暗的必需品。" },
            { out: BLOCK.BRICK, count: 4, req: [{ id: BLOCK.CLAY, count: 2 }], desc: "坚固的红色砖块。" },
            { out: BLOCK.GLASS, count: 2, req: [{ id: BLOCK.SAND, count: 2 }], desc: "透明的装饰方块。" },
            { out: BLOCK.TREASURE_CHEST, count: 1, req: [{ id: BLOCK.WOOD, count: 8 }], desc: "用于储存物品的箱子。" },
            { out: BLOCK.LANTERN, count: 1, req: [{ id: BLOCK.TORCH, count: 1 }, { id: BLOCK.IRON_ORE, count: 1 }], desc: "比火把更优雅的照明工具。" },
            { out: BLOCK.FROZEN_STONE, count: 4, req: [{ id: BLOCK.ICE, count: 2 }, { id: BLOCK.STONE, count: 2 }], desc: "寒冷的建筑石材。" },
            { out: BLOCK.GLOWSTONE, count: 1, req: [{ id: BLOCK.GLASS, count: 1 }, { id: BLOCK.TORCH, count: 2 }], desc: "人造发光石块。" },
            { out: BLOCK.METEORITE_BRICK, count: 4, req: [{ id: BLOCK.METEORITE, count: 1 }, { id: BLOCK.STONE, count: 1 }], desc: "来自外太空的建筑材料。" },
            { out: BLOCK.RAINBOW_BRICK, count: 10, req: [{ id: BLOCK.CRYSTAL, count: 1 }, { id: BLOCK.BRICK, count: 10 }], desc: "散发着彩虹光芒的砖块。" },
            { out: BLOCK.PARTY_BLOCK, count: 5, req: [{ id: BLOCK.PINK_FLOWER, count: 1 }, { id: BLOCK.DIRT, count: 5 }], desc: "让每一天都变成派对！" },
            { out: BLOCK.WOOD, count: 1, req: [{ id: BLOCK.PLANKS, count: 2 }], desc: "将木板还原为木材。" },
            { out: BLOCK.BONE, count: 2, req: [{ id: BLOCK.STONE, count: 1 }], desc: "由石头雕刻而成的骨头形状。" },
            { out: BLOCK.HAY, count: 4, req: [{ id: BLOCK.TALL_GRASS, count: 8 }], desc: "干草堆，适合建造农场。" }
        ];

        // ═══════════════════════════════════════════════════════════════════════════════
        //                                  合成系统

        // ───────────────────────── Exports ─────────────────────────
        window.TU = window.TU || {};
        Object.assign(window.TU, { Renderer });
<!-- ========================= SECTION: Core Systems ========================= -->

    <!-- ========================= MODULE: systems/crafting ========================= -->
// ═══════════════════════════════════════════════════════════════════════════════
        class CraftingSystem {
            constructor(game) {
                this.game = game;
                this.isOpen = false;
                this.selectedRecipe = null;

                this.overlay = document.getElementById('crafting-overlay');
                this.grid = document.getElementById('craft-grid');
                this.closeBtn = document.getElementById('craft-close');
                this.craftBtn = document.getElementById('craft-action-btn');
                this.toggleBtn = document.getElementById('btn-craft-toggle');

                this._init();
            }

            _init() {
                this.closeBtn.addEventListener('click', () => this.close());
                this.toggleBtn.addEventListener('click', () => this.toggle());
                this.craftBtn.addEventListener('click', () => this.craft());

                // 点击遮罩关闭
                this.overlay.addEventListener('click', (e) => {
                    if (e.target === this.overlay) this.close();
                });
            }

            toggle() {
                if (this.isOpen) this.close();
                else this.open();
            }

            open() {
                this.isOpen = true;
                if (Utils && Utils.resetGameInput) Utils.resetGameInput(this.game);
                this.overlay.classList.add('open');
                this.refresh();
                this.selectRecipe(this.selectedRecipe || RECIPES[0]);
            }

            close() {
                this.isOpen = false;
                this.overlay.classList.remove('open');
            }

            refresh() {
                this.grid.innerHTML = '';

                RECIPES.forEach(recipe => {
                    const canCraft = this._canCraft(recipe);
                    const slot = document.createElement('div');
                    slot.className = `craft-slot ${canCraft ? 'can-craft' : ''}`;
                    if (this.selectedRecipe === recipe) slot.classList.add('selected');

                    // 绘制图标
                    const tex = this.game.renderer.textures.get(recipe.out);
                    if (tex) {
                        const c = document.createElement('canvas');
                        c.width = 32; c.height = 32;
                        const ctx = c.getContext('2d', { willReadFrequently: true });
                        ctx.imageSmoothingEnabled = false;
                        ctx.drawImage(tex, 0, 0, 32, 32);
                        slot.appendChild(c);
                    }

                    slot.addEventListener('click', () => this.selectRecipe(recipe));
                    this.grid.appendChild(slot);
                });
            }

            selectRecipe(recipe) {
                this.selectedRecipe = recipe;

                // 更新网格选中状态
                const slots = this.grid.children;
                RECIPES.forEach((r, i) => {
                    if (slots[i]) slots[i].classList.toggle('selected', r === recipe);
                });

                // 更新详情
                const info = BLOCK_DATA[recipe.out];