/**
 * src/scene/shapes.js
 *
 * 纯几何工具：把「数据里的二维轮廓」变成「三维网格」。
 * 不做材质、不碰数据解析，方便单独调试。
 *
 * 坐标约定（见 CONTRACT.md 第 2 节）：
 *   数据里的 [x, z] = 东 / 南（米），Y 是高度。
 *   Three.js 的 Shape 画在 XY 平面上、沿 +Z 挤出，
 *   所以轮廓要写成 (x, -z)，挤出后再绕 X 轴 -90° 转到世界坐标（高度变成 +Y）。
 */

import * as THREE from 'three';

/** 轮廓点数组 -> THREE.Shape（自动闭合） */
export function footprintToShape(footprint) {
  const shape = new THREE.Shape();
  footprint.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

/** 轮廓包围盒（米） */
export function bboxOf(footprint) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of footprint) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

/** 轮廓形心（顶点平均，凹多边形也够用，只用于标签锚点和飞行目标） */
export function centroidOf(footprint) {
  let sx = 0;
  let sz = 0;
  for (const [x, z] of footprint) {
    sx += x;
    sz += z;
  }
  return [sx / footprint.length, sz / footprint.length];
}

/**
 * 楼体：轮廓沿高度方向挤出。
 * 返回的几何体已经转到世界坐标：底面 y=0，顶面 y=height。
 * ExtrudeGeometry 的材质分组：0 = 侧墙，1 = 顶/底盖。
 */
export function buildingGeometry(footprint, height) {
  const shape = footprintToShape(footprint);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

/** 平面多边形（绿地 / 水体 / 广场）：贴地，y 可指定 */
export function polygonGeometry(polygon, y = 0) {
  const shape = footprintToShape(polygon);
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, y, 0);
  return geometry;
}

/**
 * 道路：折线 -> 带宽度的带状网格。
 * 用每个顶点的「前后段平均方向」求法线，拐角处不用严格斜接，低多边形风格看不出来。
 */
export function ribbonGeometry(path, width, y = 0) {
  const half = width / 2;
  const n = path.length;
  if (n < 2) return null;

  const left = [];
  const right = [];
  for (let i = 0; i < n; i += 1) {
    const prev = path[Math.max(0, i - 1)];
    const next = path[Math.min(n - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const nx = -dz;
    const nz = dx;
    left.push([path[i][0] + nx * half, path[i][1] + nz * half]);
    right.push([path[i][0] - nx * half, path[i][1] - nz * half]);
  }

  const positions = [];
  const indices = [];
  for (let i = 0; i < n; i += 1) {
    positions.push(left[i][0], y, left[i][1]);
    positions.push(right[i][0], y, right[i][1]);
  }
  for (let i = 0; i < n - 1; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function trianglesToGeometry(triangles) {
  const positions = [];
  for (const tri of triangles) {
    for (const v of tri) positions.push(v[0], v[1], v[2]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * 屋顶：平顶返回 null（直接用挤出体的顶盖着色）。
 * 坡屋顶都在包围盒上搭，L 形 / U 形楼也会用矩形屋顶——低多边形风格下可接受，
 * 需要更精细时再针对单个建筑做特殊屋顶。
 *
 * @param {'flat'|'gable'|'hip'|'shed'} type
 * @param {{minX:number,maxX:number,minZ:number,maxZ:number}} bbox
 * @param {number} baseY 屋檐高度
 * @param {number} rise 屋脊相对屋檐的抬升
 */
export function roofGeometry(type, bbox, baseY, rise) {
  const { minX, maxX, minZ, maxZ } = bbox;
  const w = maxX - minX;
  const d = maxZ - minZ;
  if (type === 'flat' || rise <= 0 || w <= 0 || d <= 0) return null;

  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;

  if (type === 'gable') {
    const alongX = w >= d;
    if (alongX) {
      const A = [minX, baseY, minZ];
      const B = [maxX, baseY, minZ];
      const C = [maxX, baseY, maxZ];
      const D = [minX, baseY, maxZ];
      const E = [minX, baseY + rise, midZ];
      const F = [maxX, baseY + rise, midZ];
      return trianglesToGeometry([
        [A, B, F], [A, F, E],
        [C, D, E], [C, E, F],
        [A, E, D],
        [B, C, F],
      ]);
    }
    const A = [minX, baseY, minZ];
    const B = [maxX, baseY, minZ];
    const C = [maxX, baseY, maxZ];
    const D = [minX, baseY, maxZ];
    const E = [midX, baseY + rise, minZ];
    const F = [midX, baseY + rise, maxZ];
    return trianglesToGeometry([
      [A, E, F], [A, F, D],
      [B, C, F], [B, F, E],
      [A, B, E],
      [D, F, C],
    ]);
  }

  if (type === 'hip') {
    const inset = Math.min(w, d) * 0.22;
    const ex = Math.min(inset, w / 2 - 0.01);
    const A = [minX, baseY, minZ];
    const B = [maxX, baseY, minZ];
    const C = [maxX, baseY, maxZ];
    const D = [minX, baseY, maxZ];
    const E = [minX + ex, baseY + rise, midZ];
    const F = [maxX - ex, baseY + rise, midZ];
    return trianglesToGeometry([
      [A, B, F], [A, F, E],
      [C, D, E], [C, E, F],
      [A, E, D],
      [B, C, F],
    ]);
  }

  if (type === 'shed') {
    const A = [minX, baseY, minZ];
    const B = [maxX, baseY, minZ];
    const C = [maxX, baseY, maxZ];
    const D = [minX, baseY, maxZ];
    const A2 = [minX, baseY + rise, minZ];
    const B2 = [maxX, baseY, minZ];
    const C2 = [maxX, baseY, maxZ];
    const D2 = [minX, baseY + rise, maxZ];
    return trianglesToGeometry([
      [A2, B2, C2], [A2, C2, D2],
      [A, B, A2], [B, B2, A2],
      [C, D, D2], [C, D2, C2],
      [B, C, C2], [B, C2, B2],
      [A, A2, D2], [A, D2, D],
    ]);
  }

  return null;
}
