// 校园地图模块：挂载 C 的 SVG，负责取景、拖动缩放与手势识别。
//
// 性能要点：这张图有 16077 个 <use>，直接改 viewBox 实测约 69ms/帧（14fps）。
// 所以交互期间只改 surface 的合成层 transform（实测 16.7ms/帧，60fps），
// 停手后把增量换算成 viewBox 重绘一次（约 66ms，静止时发生），画面恢复清晰。
// 也就是「先糊后清」：拖动缩放时画面略糊，一停手就清晰。

const MAX_ZOOM = 2.5;       // 相对完整视图的最大放大倍数
const DRAG_THRESHOLD = 5;   // 指针移动超过这个像素数算拖动，这一轮不再算点选
const TAP_DELAY = 240;      // 单击要等这么久，确认不是双击才分发
const SETTLE = 140;         // 停手多久后重绘
const WHEEL_RATE = 0.0016;  // 滚轮每像素 deltaY 对应的缩放量

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const toViewBox = (v) => [v.x, v.y, v.w, v.h].map((n) => n.toFixed(2)).join(' ');

/**
 * @param {{ container: HTMLElement, url: string }} options
 * @returns {Promise<object>} 地图对象，接口形状对齐 CONTRACT.md 6.1
 */
export async function createCampusMap({ container, url }) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`地图载入失败：${response.status}`);
  const parsed = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
  const surface = document.importNode(parsed.documentElement, true);
  if (surface.nodeName.toLowerCase() !== 'svg') throw new Error('地图文件里没有 <svg>');
  surface.removeAttribute('width');
  surface.removeAttribute('height');

  const box = (surface.getAttribute('viewBox') || '0 0 1 1').split(/[\s,]+/).map(Number);
  const coordinateSize = { width: box[2], height: box[3] };

  // 空标记层，坐标空间就是地图坐标，B 独占挂载；缩放平移时自动跟随
  const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  overlay.setAttribute('class', 'mh-map-overlay');
  surface.append(overlay);
  container.replaceChildren(surface);

  // 已提交的视图（写进 viewBox）与未提交的交互增量（只写 transform）
  let frame = null;            // { type: 'fixed' | 'fit', ... }
  let base = { x: 0, y: 0, w: 1, h: 1 };  // 当前模式允许的最大视图
  let view = { ...base };      // 已写进 viewBox 的视图
  let tx = 0, ty = 0, zoom = 1;  // 未提交的平移与缩放增量
  let W = 1, H = 1;
  let interactive = false;

  const listeners = new Map();
  const pointers = new Map();
  let origin = null;      // 本轮按下位置
  let dragging = false;
  let pinch = null;
  let tapTimer = 0;
  let settleTimer = 0;

  const measure = () => { W = container.clientWidth || 1; H = container.clientHeight || 1; };

  function emit(type, payload) {
    for (const handler of listeners.get(type) || []) handler(payload);
  }

  // 按当前容器尺寸重建允许的最大视图。
  // fit 模式把 viewBox 宽高比设成容器比例，于是没有任何留白，平移缩放换算保持线性；
  // 「整张地图完整可见」由 viewBox 向外扩到纸色来表达，效果与 meet 居中一致。
  function rebuildBase() {
    measure();
    if (frame.type === 'fit') {
      const [rx, ry, rw, rh] = frame.rect;
      const k = Math.min(W / rw, H / rh);
      base = { w: W / k, h: H / k, x: rx + rw / 2 - W / k / 2, y: ry + rh / 2 - H / k / 2 };
    } else {
      const [x, y, w, h] = frame.viewBox;
      base = { x, y, w, h };
    }
  }

  function paint() {
    surface.setAttribute('viewBox', toViewBox(view));
  }

  function applyTransform() {
    surface.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${zoom.toFixed(4)})`;
  }

  // 把增量约束回允许范围：等效视图不能超出 base，缩放不能越界
  function clampLive() {
    const k = W / view.w;                    // 屏幕像素 → 地图单位
    const effW = view.w / zoom, effH = view.h / zoom;
    const zoomNow = base.w / effW;
    if (zoomNow > MAX_ZOOM) zoom *= MAX_ZOOM / zoomNow;
    const w2 = view.w / zoom, h2 = view.h / zoom;
    const px = W / 2, py = H / 2;
    let cx = view.x + (px - tx) / (zoom * k);
    let cy = view.y + (py - ty) / (zoom * k);
    cx = clamp(cx, base.x + w2 / 2, base.x + base.w - w2 / 2);
    cy = clamp(cy, base.y + h2 / 2, base.y + base.h - h2 / 2);
    tx = px - (cx - view.x) * zoom * k;
    ty = py - (cy - view.y) * zoom * k;
  }

  function clampView() {
    view.x = clamp(view.x, base.x, base.x + base.w - view.w);
    view.y = clamp(view.y, base.y, base.y + base.h - view.h);
  }

  // 以屏幕上一点为中心缩放：这一点下的地图位置保持不动
  function zoomAt(px, py, factor) {
    const zoomNow = base.w / (view.w / zoom);
    const actual = clamp(zoomNow * factor, 1, MAX_ZOOM) / zoomNow;
    if (actual === 1) return;
    zoom *= actual;
    tx = px - (px - tx) * actual;
    ty = py - (py - ty) * actual;
  }

  // 提交：把 transform 增量折算进 viewBox，重绘一次恢复清晰
  function commit() {
    clearTimeout(settleTimer);
    settleTimer = 0;
    if (tx === 0 && ty === 0 && zoom === 1) return;
    const k = W / view.w;
    view = {
      x: view.x - tx / (zoom * k),
      y: view.y - ty / (zoom * k),
      w: view.w / zoom,
      h: view.h / zoom
    };
    tx = 0; ty = 0; zoom = 1;
    surface.style.transform = '';
    surface.style.willChange = '';
    paint();
  }

  function scheduleCommit() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(commit, SETTLE);
  }

  function clearTap() { clearTimeout(tapTimer); tapTimer = 0; }

  // ---- 手势 ----
  function localPoint(event) {
    const rect = container.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function onPointerDown(event) {
    if (!interactive || event.button !== 0) return;
    if (event.target.closest?.('a')) return; // 地图自带的来源链接不参与手势
    try { surface.setPointerCapture(event.pointerId); } catch { /* 指针已失效 */ }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      origin = { x: event.clientX, y: event.clientY };
      dragging = false;
      pinch = null;
    } else if (pointers.size === 2) {
      dragging = true; // 第二根手指落下，这一轮不再算点选
      clearTap();
      pinch = null;
    }
    surface.style.willChange = 'transform';
  }

  function onPointerMove(event) {
    const prev = pointers.get(event.pointerId);
    if (!interactive || !prev) return;
    const before = { x: prev.x, y: prev.y };
    prev.x = event.clientX;
    prev.y = event.clientY;

    if (pointers.size === 1) {
      if (!dragging && Math.hypot(prev.x - origin.x, prev.y - origin.y) > DRAG_THRESHOLD) dragging = true;
      if (!dragging) return;
      tx += prev.x - before.x;
      ty += prev.y - before.y;
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (pinch) {
        const p = localPoint(event);
        if (dist > 0 && pinch.dist > 0) zoomAt(p.x, p.y, dist / pinch.dist);
        tx += mid.x - pinch.mid.x;
        ty += mid.y - pinch.mid.y;
      }
      pinch = { dist, mid };
    } else {
      return;
    }
    clampLive();
    applyTransform();
  }

  function onPointerUp(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size > 0) return;
    if (!dragging && event.type === 'pointerup' && !event.target.closest?.('a')) {
      clearTap();
      const payload = { clientX: event.clientX, clientY: event.clientY, target: event.target };
      tapTimer = setTimeout(() => emit('tap', payload), TAP_DELAY);
    }
    scheduleCommit();
  }

  function onWheel(event) {
    if (!interactive) return; // 内嵌态不拦截滚轮，页面照常滚动
    event.preventDefault();
    clearTap();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? H : 1;
    const p = localPoint(event);
    zoomAt(p.x, p.y, Math.exp(-event.deltaY * unit * WHEEL_RATE));
    clampLive();
    applyTransform();
    surface.style.willChange = 'transform';
    scheduleCommit();
  }

  function onDblClick(event) {
    if (event.target.closest?.('a')) return;
    clearTap(); // 双击取消待处理的单击，也不缩放（协议 6.4）
    emit('expand-request', { clientX: event.clientX, clientY: event.clientY });
  }

  surface.addEventListener('pointerdown', onPointerDown);
  surface.addEventListener('pointermove', onPointerMove);
  surface.addEventListener('pointerup', onPointerUp);
  surface.addEventListener('pointercancel', onPointerUp);
  surface.addEventListener('wheel', onWheel, { passive: false });
  surface.addEventListener('dblclick', onDblClick);

  return {
    surface,
    overlay,
    coordinateSize,

    /** 取景：fixed 为固定 viewBox（内嵌态），fit 为让某块区域完整可见并允许缩放平移 */
    setFrame(next) {
      frame = next;
      tx = 0; ty = 0; zoom = 1;
      rebuildBase();
      view = { ...base };
      surface.style.transform = '';
      surface.style.willChange = '';
      surface.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      paint();
    },

    /** 关掉交互后，滚轮和触摸交还给页面滚动 */
    setInteraction(enabled) {
      interactive = enabled;
      pointers.clear();
      pinch = null;
      dragging = false;
      clearTap();
      commit();
      surface.style.touchAction = enabled ? 'none' : '';
    },

    getView() {
      return {
        center: {
          u: (view.x + view.w / 2) / coordinateSize.width,
          v: (view.y + view.h / 2) / coordinateSize.height
        },
        zoom: frame?.type === 'fit' ? base.w / view.w : 1
      };
    },

    setView({ center, zoom: nextZoom = 1 }) {
      if (frame?.type !== 'fit') return;
      const z = clamp(nextZoom, 1, MAX_ZOOM);
      view = { w: base.w / z, h: base.h / z, x: 0, y: 0 };
      view.x = center.u * coordinateSize.width - view.w / 2;
      view.y = center.v * coordinateSize.height - view.h / 2;
      tx = 0; ty = 0; zoom = 1;
      clampView();
      surface.style.transform = '';
      paint();
    },

    resize() {
      const before = this.getView();
      rebuildBase();
      if (frame?.type === 'fit') {
        view = { w: base.w / before.zoom, h: base.h / before.zoom, x: 0, y: 0 };
        view.x = before.center.u * coordinateSize.width - view.w / 2;
        view.y = before.center.v * coordinateSize.height - view.h / 2;
        clampView();
      }
      paint();
    },

    on(type, handler) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(handler);
      return () => listeners.get(type)?.delete(handler);
    },

    destroy() {
      clearTimeout(tapTimer);
      clearTimeout(settleTimer);
      surface.removeEventListener('pointerdown', onPointerDown);
      surface.removeEventListener('pointermove', onPointerMove);
      surface.removeEventListener('pointerup', onPointerUp);
      surface.removeEventListener('pointercancel', onPointerUp);
      surface.removeEventListener('wheel', onWheel);
      surface.removeEventListener('dblclick', onDblClick);
      listeners.clear();
      surface.remove();
    }
  };
}
