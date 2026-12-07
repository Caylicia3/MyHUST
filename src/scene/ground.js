/**
 * src/scene/ground.js
 *
 * 地面、绿地、操场、广场、水体、路网。
 * 全部是贴地的平面 / 带状网格，颜色从 theme 取，靠 y 微差避免深度打架。
 */

import * as THREE from 'three';
import { PALETTE } from './theme.js';
import { polygonGeometry, ribbonGeometry } from './shapes.js';

const GREEN_COLOR = {
  park: PALETTE.park,
  lawn: PALETTE.lawn,
  field: PALETTE.field,
  plaza: PALETTE.plaza,
};

const ROAD_COLOR = {
  main: PALETTE.roadMain,
  sub: PALETTE.roadSub,
  walk: PALETTE.roadWalk,
};

/**
 * 各类贴地物的高度（米）。
 * 相机离得很远时，5 厘米的间隔会深度打架（表现为斜条纹），所以给到几十厘米。
 */
const Y = {
  green: 0.4,
  plaza: 0.5,
  water: 0.6,
  road: 0.8,
};

export function createGround(campus) {
  const group = new THREE.Group();
  group.name = 'ground';

  const bounds = campus.meta.bounds;
  const margin = 500;
  const width = bounds.maxX - bounds.minX + margin * 2;
  const depth = bounds.maxZ - bounds.minZ + margin * 2;
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;

  const groundMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.ground,
    roughness: 1,
    metalness: 0,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, 0, cz);
  ground.receiveShadow = true;
  ground.name = 'ground-plane';
  ground.userData.isGround = true;
  group.add(ground);

  const greenMaterialCache = new Map();
  for (const green of campus.greens) {
    if (!Array.isArray(green.polygon) || green.polygon.length < 3) continue;
    const color = GREEN_COLOR[green.kind] ?? PALETTE.lawn;
    if (!greenMaterialCache.has(color)) {
      greenMaterialCache.set(
        color,
        new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 }),
      );
    }
    const y = green.kind === 'plaza' ? Y.plaza : Y.green;
    const mesh = new THREE.Mesh(polygonGeometry(green.polygon, y), greenMaterialCache.get(color));
    mesh.receiveShadow = true;
    mesh.name = `green:${green.id}`;
    group.add(mesh);
  }

  const waterMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.water,
    roughness: 0.35,
    metalness: 0.08,
    transparent: true,
    opacity: 0.96,
  });
  for (const water of campus.waters) {
    if (!Array.isArray(water.polygon) || water.polygon.length < 3) continue;
    const mesh = new THREE.Mesh(polygonGeometry(water.polygon, Y.water), waterMaterial);
    mesh.receiveShadow = true;
    mesh.name = `water:${water.id}`;
    group.add(mesh);
  }

  const roadMaterialCache = new Map();
  for (const road of campus.roads) {
    if (!Array.isArray(road.path) || road.path.length < 2) continue;
    const kind = road.kind ?? 'sub';
    const color = ROAD_COLOR[kind] ?? PALETTE.roadSub;
    if (!roadMaterialCache.has(color)) {
      roadMaterialCache.set(
        color,
        new THREE.MeshStandardMaterial({
          color,
          roughness: 1,
          metalness: 0,
          side: THREE.DoubleSide,
        }),
      );
    }
    const geometry = ribbonGeometry(road.path, road.width ?? 6, Y.road);
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, roadMaterialCache.get(color));
    mesh.receiveShadow = true;
    mesh.name = `road:${road.id}`;
    group.add(mesh);
  }

  function dispose() {
    group.traverse((obj) => {
      if (obj.isMesh) obj.geometry.dispose();
    });
    groundMaterial.dispose();
    for (const mat of greenMaterialCache.values()) mat.dispose();
    for (const mat of roadMaterialCache.values()) mat.dispose();
    waterMaterial.dispose();
  }

  return { group, ground, dispose };
}
