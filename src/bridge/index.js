/**
 * src/bridge/index.js
 *
 * 场景（A）与界面（C）之间的唯一接口。
 *
 * - A 实现 createBridge()，把 Three.js 场景包在里面。
 * - C 只调用这里暴露的方法，不直接碰 scene/ 目录。
 * - 签名是三人契约（见 CONTRACT.md 第 5 节）。要改签名，先在群里说，三人都同意再改。
 *
 * 约定：除 ready 外，所有方法同步返回；出错统一 console.warn，不抛异常，
 * 避免一个人写崩导致整个页面白屏。
 */

/** 事件名白名单 */
export const BRIDGE_EVENTS = ['ready', 'camera', 'pick', 'editSelect', 'select'];

/** 相机状态形状（getView 的返回值） */
export const VIEW_SHAPE = {
  mode: '3d', // '3d' | 'top'
  azimuth: 0, // 弧度，0 = 正北朝向屏幕上方
  polar: 0.9, // 弧度，与 Y 轴夹角
  distance: 600, // 米
  target: { x: 0, z: 0 }, // 注视点（米制平面坐标）
};

/** 标签形状（getLabels 的返回值元素） */
export const LABEL_SHAPE = {
  id: 'b001',
  name: '图书馆',
  category: 'library',
  screenX: 0, // 容器内像素坐标
  screenY: 0,
  visible: true, // 是否在视锥内且未被遮挡
  behind: false, // 是否在相机背后
  distance: 320, // 到相机的距离（米），C 用它做远近分级
};

function createEmitter() {
  const map = new Map();
  return {
    on(evt, handler) {
      if (!BRIDGE_EVENTS.includes(evt)) {
        console.warn(`[bridge] 未知事件: ${evt}`);
        return () => {};
      }
      if (!map.has(evt)) map.set(evt, new Set());
      map.get(evt).add(handler);
      return () => map.get(evt)?.delete(handler);
    },
    emit(evt, payload) {
      const set = map.get(evt);
      if (!set) return;
      for (const fn of [...set]) {
        try {
          fn(payload);
        } catch (err) {
          console.warn(`[bridge] 事件处理出错 (${evt})`, err);
        }
      }
    },
  };
}

function noop() {}

/**
 * 空实现：C 在 A 完成场景之前用它跑界面。
 * 所有方法都是安全的空操作，getLabels 返回空数组，getView 返回默认形状。
 */
export function createNoopBridge() {
  const emitter = createEmitter();
  return {
    ready: Promise.resolve(),

    // —— 相机 ——
    flyTo: noop,
    setViewMode: noop,
    resetView: noop,
    zoomBy: noop,
    getView: () => ({ ...VIEW_SHAPE, target: { ...VIEW_SHAPE.target } }),
    setView: noop,

    // —— 高亮与筛选 ——
    highlight: noop,
    setCategoryFilter: noop,

    // —— 标签 ——
    getLabels: () => [],
    on: emitter.on,

    // —— 选点 ——
    setPickMode: noop,
    pickAt: () => null,

    // —— 纠错模式 ——
    setEditMode: noop,
    updateBuilding: noop,
    moveBuilding: noop,
    exportCampus: () => null,
    importCampus: noop,

    // —— 回忆 ——
    addMemoryAnchor: noop,
    removeMemoryAnchor: noop,
    setMemories: noop,

    // —— 氛围 ——
    setSeason: noop,

    /** 仅供 A 与测试使用：向订阅者派发事件 */
    _emit: emitter.emit,
  };
}

/**
 * 真实实现，由 A 完成。
 *
 * @param {object} options
 * @param {HTMLElement} options.container 场景挂载的 DOM 容器（必须有明确高度）
 * @param {object} options.campus          合并后的校园数据（见 CONTRACT.md 第 3 节）
 * @returns {ReturnType<typeof createNoopBridge>}
 */
export function createBridge(options) {
  throw new Error(
    '[bridge] createBridge 尚未实现（A 负责）。在 A 完成前，请使用 createNoopBridge()。' +
      ` 收到的参数: ${Object.keys(options || {}).join(', ')}`,
  );
}
