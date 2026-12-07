/**
 * src/scene/createBridge.js
 *
 * A 负责的「真实实现」。契约见 CONTRACT.md 第 5 节。
 * 这里把 Three.js 场景包起来，对外只暴露 bridge 的方法——C 的界面不直接碰 Three.js。
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PALETTE, SEASONS, resolveHeight } from './theme.js';
import { createBuildings } from './buildings.js';
import { createGround } from './ground.js';
import { createTrees } from './trees.js';
import { centroidOf } from './shapes.js';

const BRIDGE_EVENTS = ['ready', 'camera', 'pick', 'editSelect', 'select'];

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

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function createBridge({ container, campus }) {
  if (!container) throw new Error('[bridge] 缺少 container');
  if (!campus) throw new Error('[bridge] 缺少 campus 数据');

  const emitter = createEmitter();
  const bounds = campus.meta.bounds;
  const center = new THREE.Vector3(
    (bounds.minX + bounds.maxX) / 2,
    0,
    (bounds.minZ + bounds.maxZ) / 2,
  );
  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);

  /* ---------------- 渲染器 ---------------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.background);
  scene.fog = new THREE.Fog(PALETTE.fog, PALETTE.fogNear, PALETTE.fogFar);

  const camera = new THREE.PerspectiveCamera(32, 1, 5, 6000);

  /* ---------------- 光照 ---------------- */
  const hemi = new THREE.HemisphereLight(0xffffff, 0xe8e2d6, 1.05);
  hemi.position.set(0, span, 0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4e2, 1.85);
  sun.position.set(380, 700, 520);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 1.2;
  const shadowExtent = Math.max(span * 0.75, 700);
  sun.shadow.camera.left = -shadowExtent;
  sun.shadow.camera.right = shadowExtent;
  sun.shadow.camera.top = shadowExtent;
  sun.shadow.camera.bottom = -shadowExtent;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 3000;
  /* 改了正交范围必须手动更新投影矩阵，否则阴影只覆盖默认的 ±5 米 */
  sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.copy(center);
  scene.add(sun);
  scene.add(sun.target);

  /* ---------------- 场景内容 ---------------- */
  const ground = createGround(campus);
  const buildings = createBuildings(campus);
  const trees = createTrees(campus);
  scene.add(ground.group, buildings.group, trees.group);

  /* ---------------- 相机与控制器 ---------------- */
  function poseFromSpherical(target, distance, polar, azimuth) {
    return new THREE.Vector3(
      target.x + distance * Math.sin(polar) * Math.sin(azimuth),
      target.y + distance * Math.cos(polar),
      target.z + distance * Math.sin(polar) * Math.cos(azimuth),
    );
  }

  function homePose() {
    const distance = span * 0.95;
    const polar = THREE.MathUtils.degToRad(52);
    const azimuth = THREE.MathUtils.degToRad(28);
    return { position: poseFromSpherical(center, distance, polar, azimuth), target: center.clone() };
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.9;
  controls.panSpeed = 1.0;
  controls.screenSpacePanning = false;
  controls.minDistance = 60;
  controls.maxDistance = span * 1.8;
  controls.minPolarAngle = THREE.MathUtils.degToRad(4);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(82);

  const home = homePose();
  camera.position.copy(home.position);
  controls.target.copy(home.target);
  camera.lookAt(home.target);
  controls.update();

  function clampTarget() {
    const pad = 250;
    controls.target.x = clamp(controls.target.x, bounds.minX - pad, bounds.maxX + pad);
    controls.target.z = clamp(controls.target.z, bounds.minZ - pad, bounds.maxZ + pad);
    controls.target.y = 0;
  }

  /* ---------------- 相机补间 ---------------- */
  let tween = null;

  function runTween(position, target, duration = 900) {
    tween = {
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
      toPos: position.clone(),
      toTarget: target.clone(),
      start: performance.now(),
      duration,
    };
    controls.enabled = false;
  }

  function updateTween(now) {
    if (!tween) return;
    const t = clamp((now - tween.start) / tween.duration, 0, 1);
    const e = easeInOutCubic(t);
    camera.position.lerpVectors(tween.fromPos, tween.toPos, e);
    controls.target.lerpVectors(tween.fromTarget, tween.toTarget, e);
    camera.lookAt(controls.target);
    if (t >= 1) {
      tween = null;
      controls.enabled = true;
      controls.update();
    }
  }

  function resolveTarget(target) {
    if (!target) return null;
    if (target.type === 'building') {
      const entry = buildings.byId.get(target.id);
      if (!entry) return null;
      return {
        id: entry.id,
        name: entry.name,
        x: entry.center[0],
        z: entry.center[1],
        y: resolveHeight(entry.data) * 0.55,
        height: resolveHeight(entry.data),
        anchorY: resolveHeight(entry.data) + 3,
      };
    }
    if (target.type === 'point') {
      return { x: Number(target.x) || 0, z: Number(target.z) || 0, y: 0, anchorY: 2 };
    }
    return null;
  }

  /* ---------------- 状态 ---------------- */
  const state = {
    mode: '3d',
    season: 'summer',
    categoryFilter: null,
    pickMode: false,
    editMode: false,
    highlighted: null,
    memories: [],
  };

  /* ---------------- 拾取 ---------------- */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pickables = [...buildings.list.map((b) => b.body)];
  for (const b of buildings.list) if (b.roofMesh) pickables.push(b.roofMesh);
  pickables.push(ground.ground);

  function pickAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    if (!hits.length) return null;
    const hit = hits[0];
    const id = hit.object.userData?.buildingId;
    if (id) return { type: 'building', id };
    if (hit.object.userData?.isGround) {
      return {
        type: 'point',
        x: Math.round(hit.point.x * 100) / 100,
        z: Math.round(hit.point.z * 100) / 100,
      };
    }
    return null;
  }

  /* 区分「点击」和「拖拽」 */
  let pointerDown = null;
  function onPointerDown(event) {
    pointerDown = { x: event.clientX, y: event.clientY, t: performance.now() };
  }
  function onPointerUp(event) {
    if (!pointerDown) return;
    const moved = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
    const elapsed = performance.now() - pointerDown.t;
    pointerDown = null;
    if (moved > 6 || elapsed > 700) return;
    const target = pickAt(event.clientX, event.clientY);
    if (state.pickMode) {
      emitter.emit('pick', target);
      return;
    }
    if (state.editMode && target?.type === 'building') {
      emitter.emit('editSelect', buildings.byId.get(target.id)?.data ?? null);
      return;
    }
    if (target?.type === 'building') buildings.setHighlight(target.id);
    else buildings.setHighlight(null);
    state.highlighted = target?.type === 'building' ? target.id : null;
    emitter.emit('select', target);
  }
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  /* ---------------- 尺寸 ---------------- */
  function resize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  window.addEventListener('resize', resize);
  resize();

  /* ---------------- 标签投影 ---------------- */
  const tmpVec = new THREE.Vector3();
  const boundsVec = new THREE.Vector3();

  function getLabels() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    const labels = [];
    if (!width || !height) return labels;

    for (const entry of buildings.list) {
      if (state.categoryFilter && entry.category !== state.categoryFilter) continue;
      const anchorY = resolveHeight(entry.data) + 3;
      tmpVec.set(entry.center[0], anchorY, entry.center[1]);
      const distance = camera.position.distanceTo(tmpVec);
      tmpVec.project(camera);
      const behind = tmpVec.z > 1 || tmpVec.z < -1;
      const screenX = ((tmpVec.x + 1) / 2) * width;
      const screenY = ((1 - tmpVec.y) / 2) * height;
      const onScreen = screenX > -120 && screenX < width + 120 && screenY > -120 && screenY < height + 120;
      labels.push({
        id: entry.id,
        name: entry.name,
        category: entry.category,
        screenX,
        screenY,
        visible: onScreen && !behind,
        behind,
        distance,
        highlighted: entry.id === state.highlighted,
        crowded: false,
      });
    }

    /* 简易避让：近的优先（高亮的永远优先），被压住的标记 crowded，由界面决定是否隐藏 */
    const sorted = [...labels].sort((a, b) => {
      if (a.highlighted !== b.highlighted) return a.highlighted ? -1 : 1;
      return a.distance - b.distance;
    });
    const placed = [];
    for (const label of sorted) {
      if (!label.visible) continue;
      const w = label.name.length * 13 + 34;
      const h = 26;
      const rect = {
        left: label.screenX - w / 2,
        right: label.screenX + w / 2,
        top: label.screenY - h,
        bottom: label.screenY,
      };
      label.crowded = placed.some(
        (p) => rect.left < p.right && rect.right > p.left && rect.top < p.bottom && rect.bottom > p.top,
      );
      if (!label.crowded) placed.push(rect);
    }

    return labels;
  }

  /* ---------------- 主循环 ---------------- */
  let lastCameraEmit = 0;
  let rafId = 0;
  let resolved = false;

  function getView() {
    const offset = camera.position.clone().sub(controls.target);
    const distance = offset.length() || 1;
    return {
      mode: state.mode,
      azimuth: Math.atan2(offset.x, offset.z),
      polar: Math.acos(clamp(offset.y / distance, -1, 1)),
      distance,
      target: { x: controls.target.x, z: controls.target.z },
    };
  }

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    updateTween(now);
    if (controls.enabled) {
      controls.update();
      clampTarget();
    }
    renderer.render(scene, camera);

    if (now - lastCameraEmit > 60) {
      lastCameraEmit = now;
      emitter.emit('camera', getView());
    }
    if (!resolved) {
      resolved = true;
      emitter.emit('ready');
    }
  }
  rafId = requestAnimationFrame(animate);

  /* ---------------- 对外接口 ---------------- */
  const api = {
    ready: new Promise((resolve) => {
      const unsubscribe = emitter.on('ready', () => {
        unsubscribe();
        resolve();
      });
    }),

    /* —— 相机 —— */
    flyTo(target, options = {}) {
      const resolvedTarget = resolveTarget(target);
      if (!resolvedTarget) {
        console.warn('[bridge] flyTo 目标解析失败：', target);
        return;
      }
      const direction = camera.position.clone().sub(controls.target);
      if (direction.lengthSq() < 1) direction.set(0, 1, 1);
      direction.normalize();
      const distance =
        options.distance ??
        clamp(resolvedTarget.height ? resolvedTarget.height * 9 : 240, 150, span * 0.9);
      const toTarget = new THREE.Vector3(resolvedTarget.x, resolvedTarget.y, resolvedTarget.z);
      const toPos = toTarget.clone().add(direction.multiplyScalar(distance));
      runTween(toPos, toTarget, options.duration ?? 900);
    },

    setViewMode(mode) {
      if (mode !== '3d' && mode !== 'top') return;
      state.mode = mode;
      if (mode === 'top') {
        /* 俯视：正北朝上，俯角压到控制器允许的最小值 */
        const toTarget = center.clone();
        const toPos = poseFromSpherical(
          toTarget,
          span * 1.15,
          controls.minPolarAngle + 0.02,
          0,
        );
        runTween(toPos, toTarget, 850);
      } else {
        const pose = homePose();
        runTween(pose.position, pose.target, 850);
      }
    },

    resetView() {
      const pose = homePose();
      state.mode = '3d';
      runTween(pose.position, pose.target, 850);
    },

    zoomBy(direction) {
      const factor = direction > 0 ? 0.8 : 1.25;
      const offset = camera.position.clone().sub(controls.target);
      const distance = clamp(
        offset.length() * factor,
        controls.minDistance,
        controls.maxDistance,
      );
      offset.setLength(distance);
      runTween(controls.target.clone().add(offset), controls.target.clone(), 420);
    },

    getView,

    setView(view) {
      if (!view) return;
      const target = new THREE.Vector3(view.target?.x ?? controls.target.x, 0, view.target?.z ?? controls.target.z);
      const distance = clamp(Number(view.distance) || 600, controls.minDistance, controls.maxDistance);
      const polar = clamp(Number(view.polar) || 0.9, controls.minPolarAngle, controls.maxPolarAngle);
      const azimuth = Number(view.azimuth) || 0;
      const position = new THREE.Vector3(
        target.x + distance * Math.sin(polar) * Math.sin(azimuth),
        target.y + distance * Math.cos(polar),
        target.z + distance * Math.sin(polar) * Math.cos(azimuth),
      );
      if (view.mode === 'top' || view.mode === '3d') state.mode = view.mode;
      runTween(position, target, 700);
    },

    /* —— 高亮与筛选 —— */
    highlight(id) {
      state.highlighted = id ?? null;
      buildings.setHighlight(id ?? null);
    },

    setCategoryFilter(category) {
      state.categoryFilter = category ?? null;
    },

    /* —— 标签 —— */
    getLabels,

    on(evt, handler) {
      return emitter.on(evt, handler);
    },

    /* —— 选点 —— */
    setPickMode(enabled) {
      state.pickMode = Boolean(enabled);
      renderer.domElement.style.cursor = state.pickMode ? 'crosshair' : 'grab';
    },

    pickAt,

    /* —— 纠错模式 —— */
    setEditMode(enabled) {
      state.editMode = Boolean(enabled);
    },

    updateBuilding(id, patch = {}) {
      const entry = buildings.byId.get(id);
      if (!entry) {
        console.warn(`[bridge] updateBuilding 找不到 ${id}`);
        return null;
      }
      const allowed = ['name', 'category', 'levels', 'height', 'roof', 'note', 'alias'];
      Object.assign(entry.data, Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k))));
      const next = buildings.rebuild(id);
      return next?.data ?? null;
    },

    moveBuilding(id, move = {}) {
      const entry = buildings.byId.get(id);
      if (!entry) return null;
      const dx = Number(move.dx) || 0;
      const dz = Number(move.dz) || 0;
      entry.data.footprint = entry.data.footprint.map(([x, z]) => [
        Math.round((x + dx) * 100) / 100,
        Math.round((z + dz) * 100) / 100,
      ]);
      const next = buildings.rebuild(id);
      return next?.data ?? null;
    },

    exportCampus() {
      return JSON.parse(JSON.stringify(campus));
    },

    importCampus(nextCampus) {
      console.warn('[bridge] importCampus 还没实现（Day 4 需要时再补）', nextCampus ? '收到数据' : '空数据');
    },

    /* —— 回忆锚点（Day 3 由 C 接）—— */
    addMemoryAnchor(memory) {
      if (!memory) return;
      state.memories.push(memory);
    },

    removeMemoryAnchor(memoryId) {
      state.memories = state.memories.filter((m) => m.id !== memoryId);
    },

    setMemories(items) {
      state.memories = Array.isArray(items) ? [...items] : [];
    },

    /* —— 氛围 —— */
    setSeason(name) {
      const config = SEASONS[name];
      if (!config) {
        console.warn(`[bridge] 未知季节：${name}`);
        return;
      }
      state.season = name;
      scene.background.setHex(config.background);
      scene.fog.color.setHex(config.fog);
      hemi.color.setHex(config.hemiSky);
      hemi.groundColor.setHex(config.hemiGround);
      hemi.intensity = config.hemiIntensity;
      sun.color.setHex(config.sunColor);
      sun.intensity = config.sunIntensity;
      sun.position.set(...config.sunPosition);
      renderer.toneMappingExposure = config.exposure;
      trees.setLeafColors(config.leaf, config.leafConifer);
    },

    /* —— 调试/清理 —— */
    getStats() {
      return {
        buildings: buildings.list.length,
        trees: trees.count,
        roads: campus.roads.length,
        greens: campus.greens.length,
        waters: campus.waters.length,
      };
    },

    dispose() {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', resize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      buildings.dispose();
      ground.dispose();
      trees.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };

  // 让调试面板能拿到内部对象（不作为契约的一部分，C 不要用）
  api.__internal = { scene, camera, renderer, controls, buildings, ground, trees };

  return api;
}
