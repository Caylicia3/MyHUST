import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBackup, BACKUP_FORMAT, BACKUP_VERSION } from '../src/backup/backup.js';

const encoder = new TextEncoder();

function buildFiles({ mutate } = {}) {
  const manifest = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: '2026-12-08T00:00:00.000Z',
    locations: [{ id: 'loc-1', u: 0.5, v: 0.5, landmarkId: 'library', mapId: 'm', mapVersion: 1 }],
    albums: [{ id: 'album-1', locationId: 'loc-1', title: '测试', mediaIds: ['media-1'], coverMediaId: 'media-1' }],
    media: [{ id: 'media-1', kind: 'image', name: 'a.jpg', mime: 'image/jpeg', size: 3 }],
  };
  mutate?.(manifest);
  return new Map([
    ['manifest.json', encoder.encode(JSON.stringify(manifest))],
    ['media/media-1', new Uint8Array([1, 2, 3])],
  ]);
}

test('合法备份通过校验', () => {
  const { manifest, mediaBlobs } = validateBackup(buildFiles());
  assert.equal(manifest.albums.length, 1);
  assert.equal(mediaBlobs.get('media-1').size, 3);
});

test('格式不对会被拒绝', () => {
  assert.throws(() => validateBackup(buildFiles({ mutate: (m) => (m.format = 'other') })), /format/);
});

test('未知版本会被拒绝', () => {
  assert.throws(() => validateBackup(buildFiles({ mutate: (m) => (m.version = 99) })), /版本/);
});

test('缺少媒体文件会被拒绝', () => {
  const files = buildFiles();
  files.delete('media/media-1');
  assert.throws(() => validateBackup(files), /缺少媒体/);
});

test('相册引用不存在的地点会被拒绝', () => {
  assert.throws(
    () => validateBackup(buildFiles({ mutate: (m) => (m.albums[0].locationId = 'nope') })),
    /不存在的地点/,
  );
});

test('坐标越界会被拒绝', () => {
  assert.throws(() => validateBackup(buildFiles({ mutate: (m) => (m.locations[0].u = 1.5) })), /坐标/);
});
