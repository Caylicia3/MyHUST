/**
 * src/scene/trees.js
 *
 * 树：按数据里的「规则」批量生成（沿路排、绿地里撒），再用 InstancedMesh 一次画完。
 * 数据里的 trees.json 只写规则，不要手工摆几千棵。
 *
 * 三种形态：round（圆冠）/ tall（高冠）/ conifer（锥形）。
 */

import * as THREE from 'three';
import { PALETTE } from './theme.js';

const TRUNK_HEIGHT = { round: 2.8, tall: 4.0, conifer: 2.2 };
const CROWN_RADIUS = { round: 3.6, tall: 3.0, conifer: 2.5 };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointInPolygon(x, z, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i][0];
    const zi = polygon[i][1];
    const xj = polygon[j][0];
    const zj = polygon[j][1];
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + Number.EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonArea(polygon) {
  let area = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    area += polygon[j][0] * polygon[i][1] - polygon[i][0] * polygon[j][1];
  }
  return Math.abs(area / 2);
}

function polygonBBox(polygon) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of polygon) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

/** 沿折线按间距取点，并给出左右法线方向 */
function sampleAlongPolyline(path, spacing) {
  const samples = [];
  if (path.length < 2) return samples;
  for (let i = 0; i < path.length - 1; i += 1) {
    const [x1, z1] = path[i];
    const [x2, z2] = path[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const nx = -dz / len;
    const nz = dx / len;
    const steps = Math.max(1, Math.floor(len / spacing));
    for (let s = 0; s < steps; s += 1) {
      const t = (s + 0.5) / steps;
      samples.push({ x: x1 + dx * t, z: z1 + dz * t, nx, nz });
    }
  }
  return samples;
}

function pickKind(kind, random) {
  if (kind === 'mix') {
    const r = random();
    if (r < 0.55) return 'round';
    if (r < 0.85) return 'tall';
    return 'conifer';
  }
  return TRUNK_HEIGHT[kind] ? kind : 'round';
}

/** 按规则 + 显式列表生成所有树的坐标 */
function generateTrees(campus, random) {
  const trees = [];
  const roadsById = new Map(campus.roads.map((r) => [r.id, r]));
  const greensById = new Map(campus.greens.map((g) => [g.id, g]));
  const bounds = campus.meta.bounds;

  const insideBounds = (x, z, pad = 20) =>
    x > bounds.minX - pad &&
    x < bounds.maxX + pad &&
    z > bounds.minZ - pad &&
    z < bounds.maxZ + pad;

  for (const rule of campus.treeRules) {
    if (rule.along) {
      const road = roadsById.get(rule.along);
      if (!road) continue;
      const spacing = Math.max(4, Number(rule.spacing) || 12);
      const offset = Number(rule.offset) || 5;
      for (const sample of sampleAlongPolyline(road.path, spacing)) {
        for (const side of [1, -1]) {
          const jitter = (random() - 0.5) * 1.6;
          const x = sample.x + sample.nx * offset * side + jitter;
          const z = sample.z + sample.nz * offset * side + jitter;
          if (!insideBounds(x, z)) continue;
          trees.push({ x, z, kind: pickKind(rule.kind, random), scale: 0.85 + random() * 0.4 });
        }
      }
    }

    if (rule.in) {
      const green = greensById.get(rule.in);
      if (!green || !Array.isArray(green.polygon)) continue;
      const area = polygonArea(green.polygon);
      const density = Math.max(0, Number(rule.density) || 0);
      const target = Math.min(600, Math.round(area * density));
      const bbox = polygonBBox(green.polygon);
      let placed = 0;
      let guard = 0;
      while (placed < target && guard < target * 20) {
        guard += 1;
        const x = bbox.minX + random() * (bbox.maxX - bbox.minX);
        const z = bbox.minZ + random() * (bbox.maxZ - bbox.minZ);
        if (!pointInPolygon(x, z, green.polygon)) continue;
        trees.push({ x, z, kind: pickKind(rule.kind, random), scale: 0.8 + random() * 0.6 });
        placed += 1;
      }
    }
  }

  for (const tree of campus.trees) {
    trees.push({
      x: tree.x,
      z: tree.z,
      kind: pickKind(tree.kind, random),
      scale: Number(tree.scale) || 1,
    });
  }

  return trees;
}

export function createTrees(campus, seed = 20241206) {
  const random = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'trees';

  const trees = generateTrees(campus, random);
  const roundOnes = [];
  const coneOnes = [];
  for (const tree of trees) {
    if (tree.kind === 'conifer') coneOnes.push(tree);
    else roundOnes.push(tree);
  }

  const crownMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0,
    flatShading: true,
  });
  const trunkMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.trunk,
    roughness: 1,
    metalness: 0,
    flatShading: true,
  });

  const crownGeometry = new THREE.SphereGeometry(1, 8, 6);
  const coneGeometry = new THREE.ConeGeometry(1, 1, 7);
  const trunkGeometry = new THREE.CylinderGeometry(0.18, 0.26, 1, 5);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const crownMesh = new THREE.InstancedMesh(crownGeometry, crownMaterial, Math.max(1, roundOnes.length));
  crownMesh.castShadow = true;
  crownMesh.receiveShadow = true;
  roundOnes.forEach((tree, i) => {
    const trunkH = TRUNK_HEIGHT[tree.kind] * tree.scale;
    const r = CROWN_RADIUS[tree.kind] * tree.scale;
    dummy.position.set(tree.x, trunkH + r * 0.85, tree.z);
    dummy.scale.set(r, r * 0.92, r);
    dummy.rotation.y = random() * Math.PI;
    dummy.updateMatrix();
    crownMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(PALETTE.leaf[i % PALETTE.leaf.length]);
    crownMesh.setColorAt(i, color);
  });
  crownMesh.count = roundOnes.length;

  const coneMesh = new THREE.InstancedMesh(coneGeometry, crownMaterial.clone(), Math.max(1, coneOnes.length));
  coneMesh.castShadow = true;
  coneMesh.receiveShadow = true;
  coneOnes.forEach((tree, i) => {
    const trunkH = TRUNK_HEIGHT.conifer * tree.scale;
    const r = CROWN_RADIUS.conifer * tree.scale;
    const h = r * 3.1;
    dummy.position.set(tree.x, trunkH + h / 2, tree.z);
    dummy.scale.set(r, h, r);
    dummy.rotation.y = random() * Math.PI;
    dummy.updateMatrix();
    coneMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(PALETTE.leafConifer);
    coneMesh.setColorAt(i, color);
  });
  coneMesh.count = coneOnes.length;

  const trunkMesh = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, Math.max(1, trees.length));
  trunkMesh.castShadow = true;
  trees.forEach((tree, i) => {
    const trunkH = TRUNK_HEIGHT[tree.kind] * tree.scale;
    dummy.position.set(tree.x, trunkH / 2, tree.z);
    dummy.scale.set(tree.scale, trunkH, tree.scale);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);
  });
  trunkMesh.count = trees.length;

  group.add(crownMesh, coneMesh, trunkMesh);

  // instanceColor 首次写入后要标记更新
  for (const mesh of [crownMesh, coneMesh]) {
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
  }
  trunkMesh.instanceMatrix.needsUpdate = true;

  /** 换季：只改实例颜色，不重建 */
  function setLeafColors(leafPalette, coniferColor) {
    roundOnes.forEach((tree, i) => {
      color.setHex(leafPalette[i % leafPalette.length]);
      crownMesh.setColorAt(i, color);
    });
    if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;

    color.setHex(coniferColor);
    for (let i = 0; i < coneOnes.length; i += 1) coneMesh.setColorAt(i, color);
    if (coneMesh.instanceColor) coneMesh.instanceColor.needsUpdate = true;
  }

  function dispose() {
    for (const mesh of [crownMesh, coneMesh, trunkMesh]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    crownMaterial.dispose();
    trunkMaterial.dispose();
  }

  return { group, count: trees.length, setLeafColors, dispose };
}
