/**
 * src/scene/loadCampus.js
 *
 * 读 data/campus/ 下的 JSON，合并成一个 campus 对象交给场景。
 * 约定：所有以 `_` 开头的键是给人看的说明，渲染层必须忽略（这里直接删掉）。
 *
 * 用 import.meta.glob 静态打包，所以构建后不依赖任何网络请求，断网也能跑。
 */

import indexData from '../../data/campus/index.json';
import roadsData from '../../data/campus/roads.json';
import greensData from '../../data/campus/greens.json';
import watersData from '../../data/campus/waters.json';
import treesData from '../../data/campus/trees.json';

import { FLOOR_HEIGHT } from './theme.js';

const buildingModules = import.meta.glob('../../data/campus/buildings/*.json', {
  eager: true,
  import: 'default',
});

/** 深拷贝并去掉 `_` 开头的说明键 */
function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (key.startsWith('_')) continue;
      out[key] = clean(val);
    }
    return out;
  }
  return value;
}

function normalizeFootprint(footprint) {
  if (!Array.isArray(footprint)) return null;
  const points = [];
  for (const point of footprint) {
    if (!Array.isArray(point) || point.length < 2) return null;
    const x = Number(point[0]);
    const z = Number(point[1]);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    points.push([x, z]);
  }
  return points.length >= 3 ? points : null;
}

function normalizeBuilding(raw) {
  const footprint = normalizeFootprint(raw.footprint);
  if (!footprint) return null;
  if (!raw.id || !raw.name) return null;

  const levels = Number(raw.levels);
  return {
    id: String(raw.id),
    name: String(raw.name),
    category: raw.category || 'other',
    alias: Array.isArray(raw.alias) ? raw.alias.map(String) : [],
    footprint,
    levels: Number.isFinite(levels) && levels >= 1 ? Math.round(levels) : 1,
    height:
      typeof raw.height === 'number' && Number.isFinite(raw.height) && raw.height > 0
        ? raw.height
        : null,
    roof: ['flat', 'gable', 'hip', 'shed'].includes(raw.roof) ? raw.roof : 'flat',
    note: raw.note ? String(raw.note) : '',
  };
}

export async function loadCampus() {
  const meta = clean(indexData);
  const bounds = meta.bounds ?? { minX: -1200, maxX: 1200, minZ: -900, maxZ: 900 };
  const floorHeights = { ...FLOOR_HEIGHT, ...(meta.floorHeights ?? {}) };

  const buildings = [];
  const seen = new Set();
  for (const [file, mod] of Object.entries(buildingModules)) {
    const data = clean(mod);
    const area = data.area ?? 'unknown';
    for (const raw of data.buildings ?? []) {
      const building = normalizeBuilding(raw);
      if (!building) {
        console.warn(`[loadCampus] ${file} 里有楼数据不合法，跳过：`, raw?.id ?? raw);
        continue;
      }
      if (seen.has(building.id)) {
        console.warn(`[loadCampus] 楼 id 重复：${building.id}（${file}），后者被忽略`);
        continue;
      }
      seen.add(building.id);
      buildings.push({ ...building, area });
    }
  }

  const roads = (clean(roadsData).roads ?? [])
    .filter((r) => Array.isArray(r.path) && r.path.length >= 2)
    .map((r) => ({ ...r, width: Number(r.width) || 6 }));

  const greens = (clean(greensData).greens ?? []).filter(
    (g) => Array.isArray(g.polygon) && g.polygon.length >= 3,
  );

  const waters = (clean(watersData).waters ?? []).filter(
    (w) => Array.isArray(w.polygon) && w.polygon.length >= 3,
  );

  const treeData = clean(treesData);
  const treeRules = Array.isArray(treeData.rules) ? treeData.rules : [];
  const trees = Array.isArray(treeData.trees) ? treeData.trees : [];

  return {
    meta: { ...meta, bounds, floorHeights },
    buildings,
    roads,
    greens,
    waters,
    treeRules,
    trees,
  };
}
