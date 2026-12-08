import test from 'node:test';
import assert from 'node:assert/strict';
import { createZip, readZip, crc32 } from '../src/backup/zip.js';

const bytesOf = (value) => new Uint8Array(Buffer.from(value));

test('crc32 与已知值一致', () => {
  assert.equal(crc32(bytesOf('123456789')), 0xcbf43926);
});

test('ZIP 写入后能原样读回（含二进制与 UTF-8 名称）', async () => {
  const binary = new Uint8Array([0, 1, 2, 250, 251, 252]);
  const blob = await createZip([
    { name: 'manifest.json', data: JSON.stringify({ hello: '世界' }) },
    { name: 'media/图片-1', data: binary },
  ]);
  assert.ok(blob.size > 0);

  const files = await readZip(await blob.arrayBuffer());
  assert.deepEqual(JSON.parse(new TextDecoder().decode(files.get('manifest.json'))), { hello: '世界' });
  assert.deepEqual(files.get('media/图片-1'), binary);
});

test('读取损坏数据会报错而不是静默返回空', async () => {
  await assert.rejects(() => readZip(new Uint8Array([1, 2, 3, 4])), /ZIP/);
});
