#!/usr/bin/env node
/**
 * scripts/apply-patches.mjs
 *
 * 把 data/campus/patches/*.json 里的纠错补丁合并进 data/campus/buildings/*.json。
 * 由 B 定期执行。默认是 dry-run，只打印将要发生的改动；确认无误再加 --apply。
 *
 * 用法：
 *   node scripts/apply-patches.mjs            # 预览
 *   node scripts/apply-patches.mjs --apply    # 真正写入
 *   node scripts/apply-patches.mjs --apply --clean   # 写入后删除已合并的补丁文件
 *
 * 补丁格式见 CONTRACT.md 第 6.4 节。
 */

import { readFileSync, writeFileSync, readdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILDINGS_DIR = join(ROOT, 'data', 'campus', 'buildings');
const PATCHES_DIR = join(ROOT, 'data', 'campus', 'patches');

const args = new Set(process.argv.slice(2));
const APPLY = args.has('--apply');
const CLEAN = args.has('--clean');

const ALLOWED_FIELDS = ['name', 'category', 'alias', 'levels', 'height', 'roof', 'note', 'footprint'];

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function listJson(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json') && !f.startsWith('_') && !f.startsWith('.'))
    .sort();
}

function fail(msg) {
  console.error(`✗ ${msg}`);
  process.exitCode = 1;
}

function main() {
  if (!existsSync(BUILDINGS_DIR)) {
    fail(`找不到目录 ${BUILDINGS_DIR}`);
    return;
  }

  // —— 载入建筑文件 ——
  const files = new Map(); // 文件名 -> 对象
  const index = new Map(); // id -> { file, building }
  for (const name of listJson(BUILDINGS_DIR)) {
    const obj = readJson(join(BUILDINGS_DIR, name));
    if (!Array.isArray(obj.buildings)) {
      fail(`${name} 缺少 buildings 数组`);
      continue;
    }
    files.set(name, obj);
    for (const b of obj.buildings) {
      if (!b.id) {
        fail(`${name} 里有建筑缺 id`);
        continue;
      }
      if (index.has(b.id)) {
        fail(`id 重复: ${b.id}（${index.get(b.id).file} 与 ${name}）`);
        continue;
      }
      index.set(b.id, { file: name, building: b });
    }
  }

  // —— 找出下一个可用 id ——
  let maxId = 0;
  for (const id of index.keys()) {
    const m = /^b(\d+)$/.exec(id);
    if (m) maxId = Math.max(maxId, Number(m[1]));
  }
  const nextId = () => `b${String(++maxId).padStart(3, '0')}`;

  const patchFiles = listJson(PATCHES_DIR);
  if (patchFiles.length === 0) {
    console.log('没有补丁需要合并。');
    return;
  }

  const changes = [];
  const appliedPatches = [];

  for (const patchName of patchFiles) {
    let patch;
    try {
      patch = readJson(join(PATCHES_DIR, patchName));
    } catch (err) {
      fail(`${patchName} 不是合法 JSON：${err.message}`);
      continue;
    }
    const who = patch.author || patchName.replace(/\.json$/, '');
    let touched = false;

    // 1) 改属性
    for (const [id, fields] of Object.entries(patch.buildings || {})) {
      const hit = index.get(id);
      if (!hit) {
        fail(`[${who}] 建筑 ${id} 不存在，跳过`);
        continue;
      }
      for (const [key, value] of Object.entries(fields)) {
        if (!ALLOWED_FIELDS.includes(key)) {
          fail(`[${who}] ${id} 的字段 ${key} 不允许通过补丁修改，跳过`);
          continue;
        }
        const before = hit.building[key];
        if (JSON.stringify(before) === JSON.stringify(value)) continue;
        changes.push(`[${who}] ${id} ${key}: ${JSON.stringify(before)} -> ${JSON.stringify(value)}`);
        hit.building[key] = value;
        touched = true;
      }
    }

    // 2) 平移
    for (const [id, move] of Object.entries(patch.moves || {})) {
      const hit = index.get(id);
      if (!hit) {
        fail(`[${who}] 建筑 ${id} 不存在，跳过`);
        continue;
      }
      const dx = Number(move.dx) || 0;
      const dz = Number(move.dz) || 0;
      if (dx === 0 && dz === 0) continue;
      if (!Array.isArray(hit.building.footprint)) {
        fail(`[${who}] ${id} 没有 footprint，无法平移`);
        continue;
      }
      hit.building.footprint = hit.building.footprint.map(([x, z]) => [
        Math.round((x + dx) * 100) / 100,
        Math.round((z + dz) * 100) / 100,
      ]);
      changes.push(`[${who}] ${id} 平移 dx=${dx} dz=${dz}`);
      touched = true;
    }

    // 3) 新增
    for (const nb of patch.newBuildings || []) {
      if (!Array.isArray(nb.footprint) || nb.footprint.length < 3) {
        fail(`[${who}] newBuildings 里有建筑 footprint 不合法，跳过`);
        continue;
      }
      const id = nb.id && index.has(nb.id) ? nb.id : nextId();
      const { area = 'main', ...rest } = nb;
      const building = { ...rest, id };
      const fileName = `${area}.json`;
      if (!files.has(fileName)) {
        files.set(fileName, { area, buildings: [] });
      }
      files.get(fileName).buildings.push(building);
      index.set(id, { file: fileName, building });
      changes.push(`[${who}] 新增 ${id} ${building.name || ''} -> ${fileName}`);
      touched = true;
    }

    // 4) 删除
    for (const id of patch.delete || []) {
      const hit = index.get(id);
      if (!hit) {
        fail(`[${who}] 要删除的 ${id} 不存在，跳过`);
        continue;
      }
      const arr = files.get(hit.file).buildings;
      arr.splice(arr.indexOf(hit.building), 1);
      index.delete(id);
      changes.push(`[${who}] 删除 ${id}`);
      touched = true;
    }

    if (touched) appliedPatches.push(patchName);
  }

  if (changes.length === 0) {
    console.log('补丁里没有实际改动。');
    return;
  }

  console.log(`${APPLY ? '即将写入' : '预览（dry-run）'}，共 ${changes.length} 处改动：\n`);
  for (const line of changes) console.log('  ' + line);

  if (!APPLY) {
    console.log('\n确认无误后执行：node scripts/apply-patches.mjs --apply');
    return;
  }

  for (const [name, obj] of files) {
    writeFileSync(join(BUILDINGS_DIR, name), JSON.stringify(obj, null, 2) + '\n', 'utf8');
  }
  console.log(`\n✓ 已写入 ${files.size} 个建筑文件。`);

  if (CLEAN) {
    for (const name of appliedPatches) {
      unlinkSync(join(PATCHES_DIR, name));
      console.log(`  已删除补丁 ${name}`);
    }
    console.log('提醒：删除补丁后记得 git add + commit。');
  } else {
    console.log('补丁文件仍保留。确认结果无误后，可加 --clean 重新跑一次来清理。');
  }
}

main();
