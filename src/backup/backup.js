/**
 * 备份导出/导入（CONTRACT 7.5）。
 *
 * 文件布局：
 *   manifest.json          { format: 'myhust-album-backup', version: 1, ... }
 *   media/<mediaId>        原始二进制（mime、尺寸记录在 manifest.json 里）
 *
 * 导入规则：先在内存里完整校验，全部通过才写库；损坏、缺媒体、未知版本一律拒绝，
 * 不先清空原有数据。ID 冲突必须由用户选择处理方式。
 */

import { createZip, readZip } from './zip.js';

export const BACKUP_FORMAT = 'myhust-album-backup';
export const BACKUP_VERSION = 1;

const MEDIA_KINDS = new Set(['image', 'audio', 'cover']);

function toHex(size) {
  return Number.isFinite(size) ? size : 0;
}

/**
 * 导出全部地点、相册与媒体。
 * @param {import('../storage/db.js').AlbumStore} store
 */
export async function exportBackup(store) {
  const [locations, albums, media] = await Promise.all([
    store.getLocations(),
    store.getAlbums(),
    store.getAllMedia(),
  ]);

  const mediaIndex = media.map((item) => ({
    id: item.id,
    kind: item.kind,
    name: item.name ?? '',
    mime: item.mime ?? '',
    size: toHex(item.blob?.size ?? 0),
    width: item.width ?? null,
    height: item.height ?? null,
    duration: item.duration ?? null,
  }));

  const manifest = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    locations,
    albums,
    media: mediaIndex,
  };

  const files = media.map((item) => ({ name: `media/${item.id}`, data: item.blob }));
  const blob = await createZip([{ name: 'manifest.json', data: JSON.stringify(manifest, null, 2) }, ...files]);
  return { blob, manifest };
}

/** 触发浏览器下载（导出成功后调用）。 */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function fail(message) {
  throw new Error(message);
}

/**
 * 校验解压后的备份内容，不接触数据库。
 * 返回 { manifest, mediaBlobs: Map<id, Blob> } 或抛出带中文说明的错误。
 * @param {Map<string, Uint8Array>} files
 */
export function validateBackup(files) {
  const manifestBytes = files.get('manifest.json');
  if (!manifestBytes) fail('备份缺少 manifest.json');

  let manifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
  } catch {
    fail('manifest.json 不是有效的 JSON');
  }

  if (!isObject(manifest)) fail('manifest.json 结构不正确');
  if (manifest.format !== BACKUP_FORMAT) fail('不是 MyHUST 备份文件（format 不匹配）');
  if (manifest.version !== BACKUP_VERSION) fail(`不支持的备份版本：${manifest.version}`);
  if (!Array.isArray(manifest.locations) || !Array.isArray(manifest.albums) || !Array.isArray(manifest.media)) {
    fail('manifest.json 缺少 locations / albums / media 列表');
  }

  const locationIds = new Set();
  for (const item of manifest.locations) {
    if (!isObject(item) || typeof item.id !== 'string' || !item.id) fail('地点记录缺少 id');
    if (locationIds.has(item.id)) fail(`地点 id 重复：${item.id}`);
    if (typeof item.u !== 'number' || typeof item.v !== 'number') fail(`地点 ${item.id} 坐标不是数字`);
    if (item.u < 0 || item.u > 1 || item.v < 0 || item.v > 1) fail(`地点 ${item.id} 坐标越界`);
    locationIds.add(item.id);
  }

  const mediaIds = new Set();
  const mediaBlobs = new Map();
  const mediaLabels = new Map();
  for (const item of manifest.media) {
    if (!isObject(item) || typeof item.id !== 'string' || !item.id) fail('媒体记录缺少 id');
    if (mediaIds.has(item.id)) fail(`媒体 id 重复：${item.id}`);
    if (!MEDIA_KINDS.has(item.kind)) fail(`媒体 ${item.id} 类型未知：${item.kind}`);
    const bytes = files.get(`media/${item.id}`);
    if (!bytes) fail(`备份缺少媒体文件：media/${item.id}`);
    if (typeof item.size === 'number' && bytes.length !== item.size) {
      fail(`媒体文件大小不一致：media/${item.id}`);
    }
    mediaIds.add(item.id);
    mediaBlobs.set(item.id, new Blob([bytes], { type: item.mime || 'application/octet-stream' }));
    mediaLabels.set(item.id, item);
  }

  const albumIds = new Set();
  for (const item of manifest.albums) {
    if (!isObject(item) || typeof item.id !== 'string' || !item.id) fail('相册记录缺少 id');
    if (albumIds.has(item.id)) fail(`相册 id 重复：${item.id}`);
    if (!locationIds.has(item.locationId)) fail(`相册 ${item.id} 引用了不存在的地点`);
    if (!Array.isArray(item.mediaIds)) fail(`相册 ${item.id} 缺少 mediaIds`);
    for (const mediaId of item.mediaIds) {
      if (!mediaIds.has(mediaId)) fail(`相册 ${item.id} 引用了不存在的媒体 ${mediaId}`);
    }
    if (item.coverMediaId && !mediaIds.has(item.coverMediaId)) {
      fail(`相册 ${item.id} 的封面媒体不存在`);
    }
    albumIds.add(item.id);
  }

  return { manifest, mediaBlobs };
}

/**
 * 读文件 + 校验，返回可直接应用的纯数据（Blob 已还原）。
 * @param {File | Blob} file
 */
export async function readBackupFile(file) {
  let files;
  try {
    files = await readZip(await file.arrayBuffer());
  } catch (error) {
    fail(`无法读取 ZIP：${error.message}`);
  }
  return validateBackup(files);
}

/**
 * 导入策略：'overwrite' 覆盖同 id 记录，'skip' 跳过已存在记录，
 * 'copy' 给冲突记录换新 id（保留两份）。返回实际写入的统计。
 */
export async function applyBackup(store, { manifest, mediaBlobs }, { strategy = 'copy' } = {}) {
  const [existingLocationsList, existingAlbumsList, existingMediaList] = await Promise.all([
    store.getLocations(),
    store.getAlbums(),
    store.getAllMedia(),
  ]);
  const existingMedia = new Set(existingMediaList.map((item) => item.id));
  const existingAlbums = new Set(existingAlbumsList.map((item) => item.id));
  const existingLocations = new Set(existingLocationsList.map((item) => item.id));

  const locations = [];
  const albums = [];
  const media = [];
  const locationIdMap = new Map(); // 旧 id -> 新 id（copy 时用于重写引用）
  const mediaIdMap = new Map();
  let copySeq = 0;
  const copyId = (id) => `${id}-copy-${Date.now().toString(36)}-${(copySeq += 1)}`;

  for (const item of manifest.locations) {
    const conflict = existingLocations.has(item.id);
    if (conflict && strategy === 'skip') {
      locationIdMap.set(item.id, item.id);
      continue;
    }
    const id = conflict && strategy === 'copy' ? copyId(item.id) : item.id;
    locationIdMap.set(item.id, id);
    locations.push({ ...item, id });
  }

  for (const item of manifest.media) {
    const blob = mediaBlobs.get(item.id);
    if (!blob) continue;
    const conflict = existingMedia.has(item.id);
    if (conflict && strategy === 'skip') {
      mediaIdMap.set(item.id, item.id);
      continue;
    }
    const id = conflict && strategy === 'copy' ? copyId(item.id) : item.id;
    mediaIdMap.set(item.id, id);
    media.push({ ...item, id, blob });
  }

  for (const item of manifest.albums) {
    const conflict = existingAlbums.has(item.id);
    if (conflict && strategy === 'skip') continue;
    const id = conflict && strategy === 'copy' ? copyId(item.id) : item.id;
    albums.push({
      ...item,
      id,
      locationId: locationIdMap.get(item.locationId) ?? item.locationId,
      mediaIds: item.mediaIds.map((mediaId) => mediaIdMap.get(mediaId) ?? mediaId),
      coverMediaId: item.coverMediaId ? mediaIdMap.get(item.coverMediaId) ?? item.coverMediaId : null,
    });
  }

  await store.importAll({ locations, albums, media });
  return { locations, albums, media };
}
