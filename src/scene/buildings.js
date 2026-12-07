/**
 * src/scene/buildings.js
 *
 * 校园建筑：轮廓挤出 + 屋顶 + 程序化窗户贴图。
 * 建筑全部由数据生成，没有任何外部模型文件——换数据就换校园。
 */

import * as THREE from 'three';
import { PALETTE, ROOF_RISE, resolveHeight, wallColorFor } from './theme.js';
import { bboxOf, buildingGeometry, centroidOf, roofGeometry } from './shapes.js';

/**
 * 窗户贴图：一个贴图单元 = 一开间（约 4.2m）× 一层（约 3.6m）。
 * 用 canvas 画，避免引入图片资源。
 */
function createWallTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FBF9F4';
  ctx.fillRect(0, 0, size, size);

  const padX = size * 0.17;
  const padY = size * 0.24;
  const w = size - padX * 2;
  const h = size - padY * 2;

  const radius = 6;
  ctx.beginPath();
  ctx.moveTo(padX + radius, padY);
  ctx.lineTo(padX + w - radius, padY);
  ctx.quadraticCurveTo(padX + w, padY, padX + w, padY + radius);
  ctx.lineTo(padX + w, padY + h - radius);
  ctx.quadraticCurveTo(padX + w, padY + h, padX + w - radius, padY + h);
  ctx.lineTo(padX + radius, padY + h);
  ctx.quadraticCurveTo(padX, padY + h, padX, padY + h - radius);
  ctx.lineTo(padX, padY + radius);
  ctx.quadraticCurveTo(padX, padY, padX + radius, padY);
  ctx.closePath();
  ctx.fillStyle = '#C7D1D7';
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(padX + w / 2, padY + 3);
  ctx.lineTo(padX + w / 2, padY + h - 3);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  /* UV 单位约等于米：4.2m 一个开间，3.6m 一层 */
  texture.repeat.set(1 / 4.2, 1 / 3.6);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function roofColorFor(type) {
  switch (type) {
    case 'gable':
      return PALETTE.roofGable;
    case 'hip':
      return PALETTE.roofHip;
    case 'shed':
      return PALETTE.roofShed;
    default:
      return PALETTE.roofFlat;
  }
}

/**
 * 找出「顶盖」用的是哪个材质槽。
 * 不依赖 Three.js 的分组顺序（不同版本可能变），直接看哪个分组里有朝上的面。
 */
function capMaterialIndex(geometry) {
  const normal = geometry.attributes.normal;
  if (!normal) return -1;
  for (const group of geometry.groups) {
    for (let i = group.start; i < group.start + group.count; i += 1) {
      const vertex = geometry.index ? geometry.index.getX(i) : i;
      if (normal.getY(vertex) > 0.9) return group.materialIndex;
    }
  }
  return -1;
}

/**
 * @param {object} campus 归一化后的校园数据
 * @returns {{ group: THREE.Group, list: object[], byId: Map<string, object>, rebuild: Function, setHighlight: Function }}
 */
export function createBuildings(campus) {
  const group = new THREE.Group();
  group.name = 'buildings';

  const wallTexture = createWallTexture();
  const baseWallMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.wall,
    map: wallTexture,
    roughness: 0.94,
    metalness: 0,
  });

  const list = [];
  const byId = new Map();

  function buildOne(building) {
    const height = resolveHeight(building);
    const bbox = bboxOf(building.footprint);
    const [cx, cz] = centroidOf(building.footprint);

    const wallMaterial = baseWallMaterial.clone();
    wallMaterial.color.setHex(wallColorFor(building.category));

    const roofMaterial = new THREE.MeshStandardMaterial({
      color: roofColorFor(building.roof),
      roughness: 0.92,
      metalness: 0,
      side: THREE.DoubleSide,
    });

    const bodyGeometry = buildingGeometry(building.footprint, height);
    /* 顶盖用屋顶色，侧墙用带窗户的墙色；分组顺序由 Three.js 决定，这里自己判断 */
    const capIndex = capMaterialIndex(bodyGeometry);
    const materials = capIndex === 0 ? [roofMaterial, wallMaterial] : [wallMaterial, roofMaterial];
    const body = new THREE.Mesh(bodyGeometry, materials);
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData.buildingId = building.id;
    body.name = `building:${building.id}`;

    const rise = Math.min(Math.max(height * ROOF_RISE, 1.4), 6);
    const roofGeo = roofGeometry(building.roof, bbox, height, rise);
    let roofMesh = null;
    if (roofGeo) {
      roofMesh = new THREE.Mesh(roofGeo, roofMaterial);
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      roofMesh.userData.buildingId = building.id;
    }

    const entry = {
      id: building.id,
      name: building.name,
      category: building.category,
      height,
      rise,
      center: [cx, cz],
      data: building,
      body,
      roofMesh,
      wallMaterial,
      roofMaterial,
    };

    group.add(body);
    if (roofMesh) group.add(roofMesh);
    return entry;
  }

  function disposeOne(entry) {
    group.remove(entry.body);
    entry.body.geometry.dispose();
    entry.wallMaterial.dispose();
    if (entry.roofMesh) {
      group.remove(entry.roofMesh);
      entry.roofMesh.geometry.dispose();
    }
    entry.roofMaterial.dispose();
  }

  for (const building of campus.buildings) {
    if (!Array.isArray(building.footprint) || building.footprint.length < 3) {
      console.warn(`[buildings] ${building.id} 轮廓不合法，跳过`);
      continue;
    }
    const entry = buildOne(building);
    list.push(entry);
    byId.set(entry.id, entry);
  }

  /** 改了一栋楼的数据后重建它（纠错模式、改层数都会用到） */
  function rebuild(id) {
    const entry = byId.get(id);
    if (!entry) {
      console.warn(`[buildings] 没有 ${id}，无法重建`);
      return null;
    }
    disposeOne(entry);
    list.splice(list.indexOf(entry), 1);
    const next = buildOne(entry.data);
    const index = campus.buildings.findIndex((b) => b.id === id);
    if (index >= 0) campus.buildings[index] = entry.data;
    byId.set(id, next);
    list.push(next);
    return next;
  }

  let highlighted = null;
  function setHighlight(id) {
    if (highlighted === id) return;
    if (highlighted && byId.has(highlighted)) {
      const prev = byId.get(highlighted);
      prev.wallMaterial.emissive.setHex(0x000000);
      prev.wallMaterial.emissiveIntensity = 0;
    }
    highlighted = id;
    if (id && byId.has(id)) {
      const cur = byId.get(id);
      cur.wallMaterial.emissive.setHex(PALETTE.highlight);
      cur.wallMaterial.emissiveIntensity = 0.35;
    }
  }

  function dispose() {
    for (const entry of list) disposeOne(entry);
    baseWallMaterial.dispose();
    wallTexture.dispose();
    list.length = 0;
    byId.clear();
  }

  return { group, list, byId, rebuild, setHighlight, dispose };
}
