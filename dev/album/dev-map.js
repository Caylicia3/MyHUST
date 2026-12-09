/**
 * 仅用于 B 独立开发的替身地图（实现 CONTRACT 6.1 里 B 用到的部分）。
 * 真实页面里由 C 的 createCampusMap 提供；A 整合时不要打包这个文件。
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(name, attrs = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

export async function createDevMap({ container, manifest }) {
  const width = manifest.width ?? 1000;
  const height = manifest.height ?? 1400;

  const svg = el('svg', {
    class: 'dev-map-svg',
    viewBox: `0 0 ${width} ${height}`,
    preserveAspectRatio: 'xMidYMid slice',
    role: 'img',
    'aria-label': '开发用地图',
  });
  svg.style.display = 'block';
  svg.style.width = '100%';
  svg.style.height = '100%';
  svg.style.touchAction = 'none';
  svg.style.cursor = 'grab';

  const image = el('image', {
    href: manifest.image,
    x: 0,
    y: 0,
    width,
    height,
    preserveAspectRatio: 'none',
  });
  const overlay = el('g', { class: 'dev-map-overlay' });
  svg.append(image, overlay);
  container.replaceChildren(svg);

  const state = {
    x: 0,
    y: 0,
    w: width,
    h: height,
  };
  const listeners = new Map();

  function emit(type, payload) {
    for (const handler of listeners.get(type) ?? []) {
      try {
        handler(payload);
      } catch (error) {
        console.error('[dev-map]', error);
      }
    }
  }

  function applyView() {
    svg.setAttribute('viewBox', `${state.x} ${state.y} ${state.w} ${state.h}`);
  }

  function zoomAt(clientX, clientY, factor) {
    const rect = svg.getBoundingClientRect();
    const px = state.x + ((clientX - rect.left) / rect.width) * state.w;
    const py = state.y + ((clientY - rect.top) / rect.height) * state.h;
    const nextW = Math.min(width, Math.max(width / 8, state.w * factor));
    const nextH = nextW * (height / width);
    const ratioX = (px - state.x) / state.w;
    const ratioY = (py - state.y) / state.h;
    state.x = Math.min(width - nextW, Math.max(0, px - ratioX * nextW));
    state.y = Math.min(height - nextH, Math.max(0, py - ratioY * nextH));
    state.w = nextW;
    state.h = nextH;
    applyView();
  }

  let dragging = null;
  svg.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    dragging = { x: event.clientX, y: event.clientY, moved: 0, at: performance.now() };
    svg.setPointerCapture(event.pointerId);
    svg.style.cursor = 'grabbing';
  });

  svg.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - dragging.x;
    const dy = event.clientY - dragging.y;
    dragging.moved += Math.abs(dx) + Math.abs(dy);
    const rect = svg.getBoundingClientRect();
    state.x = Math.min(width - state.w, Math.max(0, state.x - (dx / rect.width) * state.w));
    state.y = Math.min(height - state.h, Math.max(0, state.y - (dy / rect.height) * state.h));
    dragging.x = event.clientX;
    dragging.y = event.clientY;
    applyView();
  });

  svg.addEventListener('pointerup', (event) => {
    if (!dragging) return;
    const info = dragging;
    dragging = null;
    svg.style.cursor = 'grab';
    if (info.moved > 6 || performance.now() - info.at > 700) return;
    emit('tap', { clientX: event.clientX, clientY: event.clientY, target: event.target });
  });

  svg.addEventListener('dblclick', (event) => {
    event.preventDefault();
    emit('expand-request', { clientX: event.clientX, clientY: event.clientY });
  });

  svg.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      zoomAt(event.clientX, event.clientY, event.deltaY > 0 ? 1.12 : 0.89);
    },
    { passive: false },
  );

  applyView();

  return {
    surface: svg,
    overlay,
    coordinateSize: { width, height },
    getView() {
      return {
        center: { u: (state.x + state.w / 2) / width, v: (state.y + state.h / 2) / height },
        zoom: width / state.w,
      };
    },
    setView(view) {
      if (!view) return;
      const zoom = Math.max(1, view.zoom || 1);
      state.w = width / zoom;
      state.h = height / zoom;
      state.x = Math.min(width - state.w, Math.max(0, (view.center?.u ?? 0.5) * width - state.w / 2));
      state.y = Math.min(height - state.h, Math.max(0, (view.center?.v ?? 0.5) * height - state.h / 2));
      applyView();
    },
    resize() {},
    on(type, handler) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(handler);
      return () => listeners.get(type)?.delete(handler);
    },
    destroy() {
      listeners.clear();
      svg.remove();
    },
  };
}
