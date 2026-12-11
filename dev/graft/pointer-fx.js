/**
 * 鼠标跟随动效：磁吸按钮 + 首屏文案视差 + 按区域分的光标动效。
 *
 * 单独一个模块，不进 dev/graft/main.js —— 那个文件负责地图动效，红线，不往里加东西。
 *
 * 三条实现原则，都是为了不跟现有样式和动效打架：
 *
 * 1. 只写 CSS 的独立 `translate` 属性，不写 `transform`。
 *    .mh-app-button:hover 已经在用 transform: translateY(-2px)，main.js 也在给
 *    #intro 整块写 transform。translate 与 transform 是两个独立属性，叠加生效，
 *    所以这里不需要改任何现有 CSS，也不会覆盖别人的 transform。
 *
 * 2. 视差只挂 #intro 的子元素，不挂 #intro 本身。
 *    main.js 滚动时会给 #intro 写 opacity 和 transform，子元素不受影响。
 *
 * 3. 测量位置时扣掉自己已经施加的位移。
 *    磁吸按钮在视差层内部，父层在漂、自己在吸，getBoundingClientRect() 两者都算进去。
 *    不扣掉的话目标位置会被自己的位移带偏，形成反馈回路。
 *
 * 降级：触屏（hover: none / pointer: coarse）和系统开了「减少动态效果」时完全不初始化，
 * 不留任何残留节点 —— 否则触屏上会留一个永远不动的光标残影。
 */

// 静态就在页面里的元素：挂载时一次抓全。
const MAGNET_SELECTOR = [
  '.mh-app-start',
  '.mh-app-button',
  '.mh-app-brand',
  '.mh-app-nav a',
  '.mh-app-music-toggle',
].join(',');

// B 相册模块运行时渲染出来的按钮（如「导出备份 / 导入备份」）。
// 它们在挂载时还不存在，必须用 MutationObserver 补抓，否则永远吸不到。
// 只认浏览区工具栏里的：相册弹窗里那二十几个取消/关闭按钮吸起来会很乱。
const MAGNET_DYNAMIC_SELECTOR = '.mh-browse-tools .mh-btn';

// 视差层：按「离镜头远近」给不同位移量。数值越小越像远景。
// 位移上限由 PARALLAX_MAX_PX 决定，不随视口尺寸放大 —— 1440×900 下早期版本
// 按视口中心算偏移，按钮被推到 left:-35px 跑出视口，所以改成固定上限。
const PARALLAX_LAYERS = [
  { selector: '.mh-app-eyebrow', depth: 0.3 },
  { selector: '.mh-app-intro h1', depth: 0.5 },
  { selector: '.mh-app-description', depth: 0.72 },
  { selector: '.mh-app-actions', depth: 1 },
];
// 最靠前那层的最大位移（px）。1.0 层在鼠标移到视口角落时走到这个值。
const PARALLAX_MAX_PX = 22;

// 磁吸：按钮朝光标移动的比例。0.34 约等于「光标离中心 100px 时按钮走 34px」。
const MAGNET_STRENGTH = 0.34;
// 磁吸生效半径相对按钮自身尺寸的倍数。超出就不吸了，避免整屏乱动。
const MAGNET_REACH = 1.6;
// 每帧向目标靠拢的比例。越小越「黏」，越大越「脆」。
const MAGNET_EASE = 0.16;
const PARALLAX_EASE = 0.1;

// ---- 光标动效：按区域分两种 ------------------------------------------------
// 用户 2026-12-12 裁定：地图上方（标题区）用「描边几何拖尾」，地图下方（相册区）用
// 「网格方块点亮」，地图面板本身不加动效。
//
// 两种都画在同一块挂在 body 上的 canvas 里（position: fixed，pointer-events: none，
// 不挡点击），按光标所在区域决定生成哪一种。区域边界取自页面几何，不写死像素。
const ZONE_TOP = 'top';         // 标题区：描边几何
const ZONE_MAP = 'map';         // 地图面板：不触发
const ZONE_BOTTOM = 'bottom';   // 相册区：网格方块

// 描边几何拖尾（方案 E）。关键点：只描边不填充 ——
// 实心色块叠三个以上就糊成一坨，线框叠再多仍是清晰的构成。
const OUTLINE_SPACING = 34;     // 走多远生成一个形状。按距离不按时间：快划不掉、静止不堆
const OUTLINE_LIFE = 900;       // 形状寿命（ms）
const OUTLINE_MAX = 30;         // 同屏上限
const OUTLINE_LINE = 2;         // 线宽（px），与页面 2px 黑边同一套

// 网格方块点亮（方案 A）。格子吸附在网格上，永远对齐、永远方正。
const GRID_CELL = 26;           // 网格边长（px）
const GRID_LIFE = 720;          // 弹起 → 保持 → 缩回的总时长（ms）
const GRID_GAP = 4;             // 格子之间的缝（px）
const GRID_MAX = 48;            // 同屏上限

// 颜色读主题变量，主题换色不用改这里。缺省值就是主题 6 的实测值。
const DEFAULT_COLORS = {
  yellow: '#ffb703',
  red: '#e63946',
  blue: '#0077b6',
  ink: '#111111',
};

/** 把 #rgb / #rrggbb / rgb() / rgba() 解析成 [r,g,b]；认不出来返回 null。 */
function parseRgb(color) {
  const c = String(color || '').trim();
  const hex6 = /^#([0-9a-f]{6})$/i.exec(c);
  if (hex6) {
    const n = parseInt(hex6[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const hex3 = /^#([0-9a-f]{3})$/i.exec(c);
  if (hex3) return [0, 1, 2].map((i) => parseInt(hex3[1][i] + hex3[1][i], 16));
  const fn = /^rgba?\(([^)]+)\)$/i.exec(c);
  if (fn) {
    const p = fn[1].split(',').map((v) => Number.parseFloat(v));
    if (p.length >= 3 && p.slice(0, 3).every((v) => Number.isFinite(v))) {
      return [p[0] | 0, p[1] | 0, p[2] | 0];
    }
  }
  return null;
}

const rgbOf = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

function prefersNoPointerFx() {
  if (typeof window.matchMedia !== 'function') return false;
  // 触屏没有 hover，光标永远不动 —— 这种情况下动效只会留下残影。
  if (window.matchMedia('(hover: none)').matches) return true;
  if (window.matchMedia('(pointer: coarse)').matches) return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function mountPointerFx(root = document) {
  if (prefersNoPointerFx()) return null;

  /** 元素 -> 已施加的位移。测量时用来还原基准位置。 */
  const applied = new Map();

  /** 沿祖先链累加本模块施加过的位移，不含 el 自身。 */
  function ancestorOffset(el) {
    let x = 0;
    let y = 0;
    for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      const t = applied.get(node);
      if (t) {
        x += t.x;
        y += t.y;
      }
    }
    return { x, y };
  }

  /** el 自身被本模块施加的位移。 */
  function ownOffset(el) {
    return applied.get(el) ?? { x: 0, y: 0 };
  }

  function writeTranslate(el, x, y) {
    applied.set(el, { x, y });
    el.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
  }

  // 磁吸列表：动态渲染出来的按钮要能后补进来，所以不能是一次性数组。
  const magnets = [];

  function createMagnet(el) {
    const m = { el, tx: 0, ty: 0, cx: 0, cy: 0, rest: null };

    // 静止位置：挂载、滚动、改尺寸时重测。测的时候扣掉全部已施加位移。
    m.measure = () => {
      const r = el.getBoundingClientRect();
      const own = ownOffset(el);
      const anc = ancestorOffset(el);
      m.rest = {
        cx: r.left + r.width / 2 - own.x - anc.x,
        cy: r.top + r.height / 2 - own.y - anc.y,
        w: r.width,
        h: r.height,
      };
    };

    m.onMove = (event) => {
      if (!m.rest) m.measure();
      // 基准 = 静止位置 + 父层此刻的视差位移。
      // 父层在漂，基准必须跟着漂，否则磁吸目标会被自己的位移带偏（实测偏 4px），
      // 形成「按钮追鼠标、鼠标又追按钮」的反馈回路。
      const anc = ancestorOffset(el);
      const dx = event.clientX - (m.rest.cx + anc.x);
      const dy = event.clientY - (m.rest.cy + anc.y);
      // 只在按钮附近吸。reach 按自身尺寸算，按钮大小不同手感一致。
      const reach = Math.max(m.rest.w, m.rest.h) * MAGNET_REACH;
      const dist = Math.hypot(dx, dy);
      if (dist > reach) {
        m.tx = 0;
        m.ty = 0;
        return;
      }
      // 边缘处衰减到 0，避免进出范围时位移突变。
      const falloff = 1 - dist / reach;
      m.tx = dx * MAGNET_STRENGTH * falloff;
      m.ty = dy * MAGNET_STRENGTH * falloff;
    };

    m.onLeave = () => {
      m.tx = 0;
      m.ty = 0;
    };

    m.step = () => {
      m.cx += (m.tx - m.cx) * MAGNET_EASE;
      m.cy += (m.ty - m.cy) * MAGNET_EASE;
      if (Math.abs(m.tx - m.cx) < 0.01) m.cx = m.tx;
      if (Math.abs(m.ty - m.cy) < 0.01) m.cy = m.ty;
      writeTranslate(m.el, m.cx, m.cy);
    };

    return m;
  }

  /** 接入一个元素；已接入的跳过。 */
  function adopt(el) {
    if (magnets.some((m) => m.el === el)) return;
    magnets.push(createMagnet(el));
  }

  /** 元素被移出文档时摘掉，别留野指针。 */
  function release(el) {
    const i = magnets.findIndex((m) => m.el === el);
    if (i === -1) return;
    applied.delete(el);
    el.style.translate = '';
    magnets.splice(i, 1);
  }

  for (const el of root.querySelectorAll(MAGNET_SELECTOR)) adopt(el);
  // 挂载时动态按钮可能已经在了（B 模块初始化比我快的情况）。
  for (const el of root.querySelectorAll(MAGNET_DYNAMIC_SELECTOR)) adopt(el);

  // 视差基准区：整个视口。鼠标在任意位置都算，没有明确的「进入/离开」。
  const intro = root.querySelector('#intro');
  const layers = intro
    ? PARALLAX_LAYERS
        .map(({ selector, depth }) => ({ el: intro.querySelector(selector), depth }))
        .filter((layer) => layer.el)
    : [];

  let ox = 0;
  let oy = 0;
  let cx = 0;
  let cy = 0;

  function onWindowMove(event) {
    for (const m of magnets) m.onMove(event);
    feedCursor(event.clientX, event.clientY, performance.now());
    // 视差以视口中心为原点：鼠标在正中时各层都在原位。
    // 归一化到 [-1, 1]，再乘固定上限 —— 位移量与屏幕大小无关。
    ox = (event.clientX - window.innerWidth / 2) / (window.innerWidth / 2);
    oy = (event.clientY - window.innerHeight / 2) / (window.innerHeight / 2);
  }

  function onLeave() {
    for (const m of magnets) m.onLeave();
    hideCursor();
    ox = 0;
    oy = 0;
  }

  // 页面滚动或改变尺寸后，按钮的基准位置变了，必须重测。
  function remeasure() {
    for (const m of magnets) m.measure();
  }

  // B 相册模块是运行时渲染的：浏览区工具栏里的按钮（如「导出备份 / 导入备份」）
  // 在本模块挂载之后才出现，所以挂载时 querySelectorAll 抓不到。
  // 这里盯着 DOM，新出现的补进去，被移除的摘掉。
  const observer = new MutationObserver((records) => {
    let added = false;
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches?.(MAGNET_DYNAMIC_SELECTOR)) {
          adopt(node);
          added = true;
        }
        // 容器整体被插入时，里面的按钮也要扫一遍。
        for (const el of node.querySelectorAll?.(MAGNET_DYNAMIC_SELECTOR) ?? []) {
          adopt(el);
          added = true;
        }
      }
      for (const node of record.removedNodes) {
        if (!(node instanceof Element)) continue;
        release(node);
        for (const el of node.querySelectorAll?.(MAGNET_DYNAMIC_SELECTOR) ?? []) release(el);
      }
    }
    // 新按钮进来时先量一次位置，否则第一次 pointermove 才量，会晚一帧。
    if (added) remeasure();
  });
  observer.observe(root === document ? document.body : root, {
    childList: true,
    subtree: true,
  });

  // ---- 区域判定 ----------------------------------------------------------
  // 边界取自页面几何，不写死像素：
  //   面板上缘（= 遮罩下沿，滚动时由 main.js 移动）之上算「标题区」，
  //   面板上缘到相册区顶部算「地图」，相册区往下算「相册区」。
  const mapCover = root.querySelector('#map-cover');
  const albums = root.querySelector('#albums');

  function zoneAt(x, y) {
    if (albums) {
      const a = albums.getBoundingClientRect();
      // 相册区顶部露出来之后，下方全部算相册区（相册区下面没有别的东西了）
      if (a.top <= window.innerHeight && y >= a.top) return ZONE_BOTTOM;
    }
    if (mapCover) {
      const c = mapCover.getBoundingClientRect();
      // 遮罩下沿就是面板上缘：光标在它上面就是标题区
      if (y < c.bottom) return ZONE_TOP;
      return ZONE_MAP;
    }
    return ZONE_MAP;
  }

  // ---- canvas ------------------------------------------------------------
  const shapes = [];        // 标题区的描边几何
  const cells = new Map();  // 相册区的网格方块，key = "列,行"
  let cursorCanvas = null;
  let cursorCtx = null;
  let cursorDpr = 1;
  let colors = {
    yellow: parseRgb(DEFAULT_COLORS.yellow),
    red: parseRgb(DEFAULT_COLORS.red),
    blue: parseRgb(DEFAULT_COLORS.blue),
    ink: parseRgb(DEFAULT_COLORS.ink),
  };
  let palette = [];
  let pointerSeen = false;
  let currentZone = ZONE_MAP;
  let travelled = 0;
  let lastPoint = null;
  let lastCell = null;
  let order = 0;

  /** 主题可以覆盖四个颜色；读不到就用主题 6 的实测值。 */
  function readColors() {
    try {
      const cs = getComputedStyle(document.documentElement);
      const pick = (name, fallback) => parseRgb(cs.getPropertyValue(name).trim()) ?? parseRgb(fallback);
      colors = {
        yellow: pick('--t-fx-yellow', DEFAULT_COLORS.yellow),
        red: pick('--t-fx-red', DEFAULT_COLORS.red),
        blue: pick('--t-fx-blue', DEFAULT_COLORS.blue),
        ink: pick('--t-fx-ink', DEFAULT_COLORS.ink),
      };
      // 四色轮换是有序的（黄 → 红 → 蓝 → 墨），包豪斯色带本身就是有序的
      palette = [colors.yellow, colors.red, colors.blue, colors.ink];
    } catch {
      palette = [
        parseRgb(DEFAULT_COLORS.yellow),
        parseRgb(DEFAULT_COLORS.red),
        parseRgb(DEFAULT_COLORS.blue),
        parseRgb(DEFAULT_COLORS.ink),
      ];
    }
  }

  function sizeCanvas() {
    if (!cursorCanvas) return;
    cursorDpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    cursorCanvas.width = Math.round(w * cursorDpr);
    cursorCanvas.height = Math.round(h * cursorDpr);
    cursorCanvas.style.width = `${w}px`;
    cursorCanvas.style.height = `${h}px`;
    readColors();
  }

  try {
    cursorCanvas = document.createElement('canvas');
    cursorCanvas.className = 'mh-pointer-trail';
    cursorCanvas.setAttribute('aria-hidden', 'true');
    cursorCanvas.style.cssText = [
      'position:fixed', 'left:0', 'top:0', 'z-index:80',
      'pointer-events:none', 'margin:0', 'border:0',
    ].join(';');
    cursorCtx = cursorCanvas.getContext('2d');
    document.body.append(cursorCanvas);
    sizeCanvas();
  } catch (error) {
    console.error('MyHUST pointer cursor fx init failed:', error);
    cursorCanvas = null;
    cursorCtx = null;
  }

  /** 点亮一个网格方块；已经亮着的格子不重复点亮。 */
  function lightCell(col, row, now, delay) {
    const key = `${col},${row}`;
    if (cells.has(key)) return;
    if (cells.size >= GRID_MAX) {
      // 超上限时丢最旧的那个，别让数组无限长
      const oldest = cells.keys().next().value;
      cells.delete(oldest);
    }
    cells.set(key, {
      x: col * GRID_CELL,
      y: row * GRID_CELL,
      t0: now + delay,
      color: palette[order++ % palette.length],
    });
  }

  /** 光标一动就按所在区域生成东西。 */
  function feedCursor(x, y, now) {
    pointerSeen = true;
    const zone = zoneAt(x, y);
    // 跨区时清掉上一个区域的遗留，别让两种动效混在一起
    if (zone !== currentZone) {
      shapes.length = 0;
      cells.clear();
      travelled = 0;
      lastPoint = null;
      lastCell = null;
      currentZone = zone;
    }

    if (zone === ZONE_MAP) {
      lastPoint = { x, y };
      return;
    }

    if (zone === ZONE_BOTTOM) {
      const col = Math.floor(x / GRID_CELL);
      const row = Math.floor(y / GRID_CELL);
      if (lastCell && lastCell.col === col && lastCell.row === row) {
        lastPoint = { x, y };
        return;
      }
      // 快速划过时把中间跳过的格子也补上，尾巴才连得起来
      if (lastCell) {
        const steps = Math.max(Math.abs(col - lastCell.col), Math.abs(row - lastCell.row));
        for (let i = 1; i <= steps; i++) {
          lightCell(
            Math.round(lastCell.col + ((col - lastCell.col) * i) / steps),
            Math.round(lastCell.row + ((row - lastCell.row) * i) / steps),
            now,
            i * 14,
          );
        }
      } else {
        lightCell(col, row, now, 0);
      }
      lastCell = { col, row };
      lastPoint = { x, y };
      return;
    }

    // ZONE_TOP：按移动距离生成描边形状
    if (!lastPoint) {
      lastPoint = { x, y };
      return;
    }
    const dx = x - lastPoint.x;
    const dy = y - lastPoint.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.5) return;
    travelled += d;
    while (travelled >= OUTLINE_SPACING) {
      travelled -= OUTLINE_SPACING;
      if (shapes.length >= OUTLINE_MAX) shapes.shift();
      const len = d || 1;
      shapes.push({
        x, y,
        // 继承一部分指针速度：先被甩出去，再滑停
        vx: (dx / len) * 70,
        vy: (dy / len) * 70,
        target: 20 + (order * 13) % 22,
        rot: (order * 41) % 90,
        spin: (order % 2 ? 1 : -1) * (30 + (order * 17) % 50),
        // 方 / 三角 / 方 轮换 —— 两种基本几何形
        triangle: order % 3 === 1,
        color: palette[order++ % palette.length],
        t: now,
      });
    }
    lastPoint = { x, y };
  }

  function drawCursor(now) {
    if (!cursorCtx) return;
    const ctx = cursorCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cursorCanvas.width, cursorCanvas.height);
    if (!pointerSeen) return;
    ctx.setTransform(cursorDpr, 0, 0, cursorDpr, 0, 0);

    // 网格方块：0→18% 弹起，18%→62% 保持，62%→100% 缩回
    for (const [key, c] of cells) {
      const age = now - c.t0;
      if (age < 0) continue;
      if (age > GRID_LIFE) { cells.delete(key); continue; }
      const k = age / GRID_LIFE;
      const scale = k < 0.18 ? k / 0.18 : k < 0.62 ? 1 : 1 - (k - 0.62) / 0.38;
      const size = (GRID_CELL - GRID_GAP) * scale;
      if (size <= 0.5) continue;
      const off = (GRID_CELL - size) / 2;
      ctx.fillStyle = rgbOf(c.color);
      ctx.fillRect(c.x + off, c.y + off, size, size);
    }

    // 描边几何：只 stroke 不 fill —— 实心叠三个以上就糊，线框叠再多仍清晰
    for (let i = shapes.length - 1; i >= 0; i--) {
      const s = shapes[i];
      const age = now - s.t;
      if (age > OUTLINE_LIFE) { shapes.splice(i, 1); continue; }
      const k = age / OUTLINE_LIFE;
      // 弹簧：尺寸从 0 弹到目标值，带一点过冲
      const spring = 1 - Math.exp(-age / 90) * Math.cos(age / 26);
      const size = s.target * spring;
      if (size <= 0.6) continue;
      // 速度指数衰减
      const decay = (1 - Math.exp(-age / 260)) * 0.26;
      const px = s.x + s.vx * decay;
      const py = s.y + s.vy * decay;
      const rot = ((s.rot + s.spin * k) * Math.PI) / 180;
      const r = size / 2;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      // life 同时乘到透明度和半径上 —— 形状是「缩着死」而不是突然消失
      ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      ctx.lineWidth = OUTLINE_LINE;
      ctx.strokeStyle = rgbOf(s.color);
      ctx.beginPath();
      if (s.triangle) {
        for (let v = 0; v < 3; v++) {
          const a = (v / 3) * Math.PI * 2 - Math.PI / 2;
          const rr = r * 1.15;
          if (v === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
      } else {
        ctx.rect(-r, -r, size, size);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** 光标离开窗口：清空，画布随之清空，不留残影。 */
  function hideCursor() {
    pointerSeen = false;
    shapes.length = 0;
    cells.clear();
    travelled = 0;
    lastPoint = null;
    lastCell = null;
    if (cursorCtx) {
      cursorCtx.setTransform(1, 0, 0, 1, 0, 0);
      cursorCtx.clearRect(0, 0, cursorCanvas.width, cursorCanvas.height);
    }
  }

  function onResize() {
    remeasure();
    sizeCanvas();
  }

  let frame = 0;
  function loop() {
    for (const m of magnets) m.step();
    cx += (ox - cx) * PARALLAX_EASE;
    cy += (oy - cy) * PARALLAX_EASE;
    if (Math.abs(ox - cx) < 0.002) cx = ox;
    if (Math.abs(oy - cy) < 0.002) cy = oy;
    // 反向位移：鼠标往右，各层往左 —— 这样才像镜头在转，而不是内容跟着鼠标跑。
    for (const layer of layers) {
      writeTranslate(
        layer.el,
        -cx * layer.depth * PARALLAX_MAX_PX,
        -cy * layer.depth * PARALLAX_MAX_PX,
      );
    }
    drawCursor(performance.now());
    frame = requestAnimationFrame(loop);
  }

  remeasure();
  window.addEventListener('pointermove', onWindowMove, { passive: true });
  // pointerleave 不冒泡、在 window 上也不触发，只能挂在根元素上。
  document.documentElement.addEventListener('pointerleave', onLeave);
  window.addEventListener('blur', onLeave);
  window.addEventListener('resize', onResize);
  window.addEventListener('scroll', remeasure, { passive: true });
  frame = requestAnimationFrame(loop);

  return {
    magnets: () => magnets.map((m) => m.el),
    layers: layers.map((l) => ({ el: l.el, depth: l.depth })),
    // 调试用：当前区域、两种动效各自的数量、画布。
    zone: () => currentZone,
    zoneAt: (x, y) => zoneAt(x, y),
    shapes: () => shapes.map((s) => ({ x: s.x, y: s.y, age: performance.now() - s.t })),
    cells: () => [...cells.values()].map((c) => ({ x: c.x, y: c.y, age: performance.now() - c.t0 })),
    cursorCanvas: () => cursorCanvas,
    state: () => ({ ox, oy, cx, cy }),
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('pointermove', onWindowMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', remeasure);
      applied.clear();
      for (const m of magnets) m.el.style.translate = '';
      for (const layer of layers) layer.el.style.translate = '';
      magnets.length = 0;
      cursorCanvas?.remove();
      shapes.length = 0;
      cells.clear();
      cursorCanvas = null;
      cursorCtx = null;
    },
  };
}

// ---- 本页自挂载（与 audio.js 同一模式）------------------------------------
// 页面里已经有 <script type="module" src="/dev/graft/pointer-fx.js">，
// 所以这里直接跑；正式骨架页要接的话在 src/main.js 里调 mountPointerFx()。

let fx = null;
try {
  fx = mountPointerFx();
} catch (error) {
  fx = null;
  console.error('MyHUST pointer fx init failed:', error);
}

window.addEventListener('pagehide', () => fx?.destroy(), { once: true });

// 本页只在开发时用，直接挂出来方便在控制台里查状态。
window.myHUSTPointerFx = fx;
