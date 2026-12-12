/**
 * 地图标记层：在 C 提供的 map.overlay 里挂 SVG 标记。
 *
 * - 标记位置用归一化坐标 (u,v) × map.coordinateSize 换算，随 C 的缩放/拖动一起走；
 * - 标记本身按屏幕像素保持大小（用 overlay 的 CTM 反算缩放比例）；
 * - 标记不接收 pointer 事件，点击统一由 C 的 tap 事件到达，避免和拖动冲突。
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** @param {string} name @param {Record<string,string>} [attrs] */
function svgEl(name, attrs = {}) {
  const el = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

export class MarkerLayer {
  /**
   * @param {{ map: any, manifest: any, onTap?: (locationId: string) => void }} options
   */
  constructor({ map, manifest, onTap }) {
    this.map = map;
    this.manifest = manifest ?? {};
    this.onTap = onTap;
    this.locations = [];
    this.hitRadius = 26; // 屏幕像素
    this.root = null;
    this.nodes = new Map();
    this.scale = 1;
    this.timer = 0;
    this.attach();
  }

  attach() {
    const overlay = this.map?.overlay;
    if (!overlay) throw new Error('地图接口缺少 overlay，无法挂载相册标记');
    this.root = svgEl('g', { class: 'mh-markers' });
    overlay.appendChild(this.root);
    this.syncLoop();
  }

  /** 覆盖层可能被整体替换（展开/收起），重新挂载。 */
  reattach() {
    if (!this.root) return;
    const overlay = this.map?.overlay;
    if (overlay && this.root.parentNode !== overlay) overlay.appendChild(this.root);
  }

  syncLoop() {
    const tick = () => {
      this.syncScale();
      this.timer = window.setTimeout(tick, 120);
    };
    this.timer = window.setTimeout(tick, 0);
  }

  /** 用 CTM 的缩放分量，让标记保持屏幕像素大小。 */
  syncScale() {
    const overlay = this.map?.overlay;
    if (!overlay || !this.root) return;
    const ctm = overlay.getScreenCTM?.();
    const scale = ctm && Number.isFinite(ctm.a) && ctm.a > 0 ? ctm.a : 1;
    if (Math.abs(scale - this.scale) > 0.001) {
      this.scale = scale;
      for (const node of this.nodes.values()) {
        node.setAttribute('transform', `translate(${node.dataset.x} ${node.dataset.y}) scale(${1 / this.scale})`);
      }
    }
  }

  /** @param {any[]} locations */
  render(locations) {
    this.locations = locations.filter((item) => item.markerVisible !== false);
    const valid = new Set(this.locations.map((item) => item.id));
    for (const [id, node] of this.nodes) {
      if (!valid.has(id)) {
        node.remove();
        this.nodes.delete(id);
      }
    }
    const size = this.map.coordinateSize ?? this.manifest;
    const width = Number(size?.width) || 1;
    const height = Number(size?.height) || 1;
    for (const location of this.locations) {
      const x = location.u * width;
      const y = location.v * height;
      let node = this.nodes.get(location.id);
      if (!node) {
        node = this.buildNode(location);
        this.nodes.set(location.id, node);
        this.root.appendChild(node);
      }
      node.dataset.x = String(x);
      node.dataset.y = String(y);
      node.setAttribute('transform', `translate(${x} ${y}) scale(${1 / this.scale})`);
    }
  }

  buildNode(location) {
    const group = svgEl('g', {
      class: 'mh-marker',
      'data-location-id': location.id,
      'pointer-events': 'none',
    });
    const icon = this.manifest.markerIcon;
    if (icon) {
      const image = svgEl('image', {
        href: icon,
        x: '-12',
        y: '-30',
        width: '24',
        height: '30',
        'pointer-events': 'none',
      });
      group.appendChild(image);
    } else {
      group.appendChild(svgEl('path', {
        d: 'M0 0 C -8 -10.5 -10.5 -16.5 -10.5 -22.5 A 10.5 10.5 0 1 1 10.5 -22.5 C 10.5 -16.5 8 -10.5 0 0 Z',
        class: 'mh-marker-pin',
        'pointer-events': 'none',
      }));
      group.appendChild(svgEl('circle', { cx: '0', cy: '-22.5', r: '4.2', class: 'mh-marker-dot' }));
    }
    group.appendChild(svgEl('title', {})).textContent = location.title ?? '相册标记';
    return group;
  }

  /**
   * 把一个地图坐标点换算到客户端坐标（用于命中判断）。
   * @returns {{x:number,y:number}|null}
   */
  toClient(x, y) {
    const overlay = this.map?.overlay;
    const ctm = overlay?.getScreenCTM?.();
    if (!ctm) return null;
    return {
      x: ctm.a * x + ctm.c * y + ctm.e,
      y: ctm.b * x + ctm.d * y + ctm.f,
    };
  }

  /** 客户端坐标附近最近的标记（屏幕像素距离）。 */
  hitTest(clientX, clientY, radius = this.hitRadius) {
    const size = this.map.coordinateSize ?? this.manifest;
    const width = Number(size?.width) || 1;
    const height = Number(size?.height) || 1;
    let best = null;
    for (const location of this.locations) {
      const point = this.toClient(location.u * width, location.v * height);
      if (!point) continue;
      // 标记视觉中心在尖端上方约 30px 处
      const dx = point.x - clientX;
      const dy = point.y - 30 - clientY;
      const distance = Math.hypot(dx, dy);
      if (distance <= radius && (!best || distance < best.distance)) {
        best = { location, distance };
      }
    }
    return best?.location ?? null;
  }

  /** 客户端坐标 -> 归一化地图坐标。 */
  clientToMap(clientX, clientY) {
    const overlay = this.map?.overlay;
    const ctm = overlay?.getScreenCTM?.();
    if (!ctm) return null;
    const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    const size = this.map.coordinateSize ?? this.manifest;
    const width = Number(size?.width) || 1;
    const height = Number(size?.height) || 1;
    return {
      u: Math.min(1, Math.max(0, point.x / width)),
      v: Math.min(1, Math.max(0, point.y / height)),
    };
  }

  destroy() {
    window.clearTimeout(this.timer);
    this.root?.remove();
    this.nodes.clear();
    this.locations = [];
  }
}

/** 判断归一化坐标是否落在某个 landmark 的 hitArea 多边形内。 */
export function landmarkAt(manifest, u, v) {
  const landmarks = Array.isArray(manifest?.landmarks) ? manifest.landmarks : [];
  let best = null;
  let nearest = Infinity;
  for (const landmark of landmarks) {
    const area = landmark.hitArea;
    if (!Array.isArray(area) || area.length < 3) continue;
    if (!pointInPolygon(u, v, area)) continue;
    // 相邻地标的点选区有重叠时，选距离地标中心最近的一处。
    const distance = Number.isFinite(landmark.u) && Number.isFinite(landmark.v)
      ? Math.hypot((u - landmark.u) * (manifest.width || 1), (v - landmark.v) * (manifest.height || 1))
      : Infinity;
    if (!best || distance < nearest) { best = landmark; nearest = distance; }
  }
  return best;
}

function pointInPolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
