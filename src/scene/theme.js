/**
 * src/scene/theme.js
 *
 * 画风相关的全部颜色、光照、季节参数集中在这里。
 * 目的：A 反复调色只改这一个文件；C 的界面配色从这里取值，两边不会打架。
 *
 * 色板目标（参考图三）：低多边形 + 奶油白墙面 + 灰蓝屋顶 + 黄绿树冠 + 白雾化边。
 * 颜色一律写成 0xRRGGBB 数字，Three.js 直接吃。
 */

export const PALETTE = {
  // 环境
  background: 0xf4f3ef,
  fog: 0xf4f3ef,
  fogNear: 1100,
  fogFar: 3200,

  // 地面与铺装：路比地面浅一号，读起来像「白色小路」
  ground: 0xe9e6dd,
  roadMain: 0xfaf8f3,
  roadSub: 0xf5f3ed,
  roadWalk: 0xf2f0ea,
  plaza: 0xf0ede5,
  park: 0xcfe0b4,
  lawn: 0xd8e6c0,
  field: 0xe4b89f,
  water: 0xb4d0da,

  // 建筑
  wall: 0xf9f6f0,
  wallAlt: 0xf1ebe0,
  wallWarm: 0xeadcc8,
  window: 0xc6d0d6,
  roofFlat: 0xb7c2ca,
  roofGable: 0xa8b6c0,
  roofHip: 0xb4aa9d,
  roofShed: 0xa0b0bb,

  // 植物
  trunk: 0xb6a58e,
  leaf: [0xa9c87e, 0x93b968, 0xc3d89a, 0x7fa85c],
  leafConifer: 0x6f9954,

  // 交互
  highlight: 0xffc98a,
};

/** 层高（米）：数据里 height 为 null 时按层数 × 层高推算 */
export const FLOOR_HEIGHT = {
  teaching: 3.6,
  library: 3.6,
  lab: 3.6,
  admin: 3.6,
  dorm: 3.0,
  canteen: 3.0,
  sports: 6.0,
  default: 3.3,
};

/** 屋顶额外高度系数（相对建筑高度） */
export const ROOF_RISE = 0.16;

/** 建筑按分类取墙面色，避免全城一个色 */
export function wallColorFor(category) {
  switch (category) {
    case 'dorm':
      return PALETTE.wallWarm;
    case 'library':
    case 'admin':
      return PALETTE.wall;
    case 'sports':
      return PALETTE.wallAlt;
    default:
      return PALETTE.wall;
  }
}

/** 单一建筑的最终高度（米） */
export function resolveHeight(building) {
  if (typeof building.height === 'number' && building.height > 0) return building.height;
  const levels = Math.max(1, Number(building.levels) || 1);
  const fh = FLOOR_HEIGHT[building.category] ?? FLOOR_HEIGHT.default;
  return levels * fh;
}

/**
 * 季节 / 时段预设。
 * 只换「颜色 + 光强」，不换几何，所以切换是瞬时的。
 */
export const SEASONS = {
  summer: {
    label: '夏',
    background: 0xf4f3ef,
    fog: 0xf4f3ef,
    hemiSky: 0xffffff,
    hemiGround: 0xe8e2d6,
    hemiIntensity: 1.05,
    sunColor: 0xfff4e2,
    sunIntensity: 1.85,
    sunPosition: [380, 700, 520],
    leaf: [0xa9c87e, 0x93b968, 0xc3d89a, 0x7fa85c],
    leafConifer: 0x6f9954,
    exposure: 1.0,
  },
  autumn: {
    label: '秋',
    background: 0xf6f1e8,
    fog: 0xf6f1e8,
    hemiSky: 0xfff6ea,
    hemiGround: 0xe6dcc9,
    hemiIntensity: 1.0,
    sunColor: 0xffe6c2,
    sunIntensity: 1.75,
    sunPosition: [420, 620, 480],
    leaf: [0xdcb26a, 0xc98f4e, 0xe3c68b, 0xb5763c],
    leafConifer: 0x7f8f52,
    exposure: 1.0,
  },
  dusk: {
    label: '黄昏',
    background: 0xece3e6,
    fog: 0xe9dcdc,
    hemiSky: 0xffe7d6,
    hemiGround: 0xcbb6ae,
    hemiIntensity: 0.85,
    sunColor: 0xffd0a4,
    sunIntensity: 1.5,
    sunPosition: [-520, 300, 620],
    leaf: [0xb39a72, 0x9a8560, 0xc7b083, 0x876f4d],
    leafConifer: 0x6a7452,
    exposure: 1.02,
  },
  night: {
    label: '夜',
    background: 0x30384a,
    fog: 0x2d3444,
    hemiSky: 0x6b7ea0,
    hemiGround: 0x2b3038,
    hemiIntensity: 0.55,
    sunColor: 0x9fb6d8,
    sunIntensity: 0.55,
    sunPosition: [260, 480, 380],
    leaf: [0x5c7358, 0x4d6349, 0x6b8364, 0x42563f],
    leafConifer: 0x3d5039,
    exposure: 1.05,
  },
};

export const SEASON_ORDER = ['summer', 'autumn', 'dusk', 'night'];
