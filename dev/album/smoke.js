/** 无头冒烟测试：不打开页面也能验证 B 模块主流程。结果写进 #out 与 document.title。 */
import { createDevMap } from './dev-map.js';
import { createDevManifest } from './dev-manifest.js';
import { createAlbumApp } from '../../src/album/album-app.js';
import { exportBackup } from '../../src/backup/backup.js';
import { buildCover } from '../../src/album/cover.js';

const out = document.querySelector('#out');
const lines = [];
const log = (message) => {
  lines.push(message);
  out.textContent = lines.join('\n');
};
log('module-loaded');
window.addEventListener('error', (event) => log('page-error=' + (event.message || event.error)));
window.addEventListener('unhandledrejection', (event) => log('page-rejection=' + (event.reason?.message || event.reason)));

function waitFor(check, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      let value = false;
      try {
        value = check();
      } catch {
        value = false;
      }
      if (value) return resolve(value);
      if (Date.now() - started > timeout) return reject(new Error('等待超时'));
      setTimeout(tick, 60);
    };
    tick();
  });
}

const dialogButtons = () => [...document.querySelectorAll('.mh-dialog[open] .mh-btn')];
const clickButton = async (predicate) => {
  const button = dialogButtons().find(predicate);
  if (!button) throw new Error('找不到按钮：' + dialogButtons().map((b) => b.textContent).join(' | '));
  button.click();
  await new Promise((resolve) => setTimeout(resolve, 60));
};

async function main() {
  log('main-start');
  const base = new URL('.', window.location.href).href;
  const manifest = createDevManifest(base);
  const mapEl = document.querySelector('#map');
  const map = await createDevMap({ container: mapEl, manifest });
  log('map-ready');
  const app = await createAlbumApp({
    map,
    manifest,
    browseContainer: document.querySelector('#browse'),
    modalContainer: document.querySelector('#modal'),
    config: { assetBase: base },
  });
  log('app-ready');
  log('empty-state=' + Boolean(document.querySelector('.mh-empty')));

  // 1. 点空地 -> 新建相册
  const rect = mapEl.getBoundingClientRect();
  await app.onTap({ clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height * 0.45 });
  await waitFor(() => document.querySelector('dialog[open]'));
  log('editor-opened');
  const input = document.querySelector('.mh-input');
  input.value = '冒烟相册';
  input.dispatchEvent(new Event('input'));
  const textarea = document.querySelector('.mh-textarea');
  textarea.value = '无头测试写入的正文';
  textarea.dispatchEvent(new Event('input'));
  await clickButton((button) => button.textContent.includes('保存相册'));
  await waitFor(() => app.albums.length === 1);
  log('album-saved=' + app.albums[0].title);
  log('marker-count=' + document.querySelectorAll('.mh-marker').length);
  log('browse-card=' + document.querySelectorAll('.mh-card').length);
  log('cover-created=' + Boolean(app.albums[0].coverMediaId));

  // 2. 编辑相册正文
  const spot = app.locations[0];
  await app.openEditor({ mode: 'edit', location: spot, album: app.albums[0] });
  await waitFor(() => document.querySelector('dialog[open]'));
  document.querySelector('.mh-textarea').value = '编辑后的正文';
  document.querySelector('.mh-textarea').dispatchEvent(new Event('input'));
  await clickButton((button) => button.textContent.includes('保存修改'));
  await waitFor(async () => false).catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 400));
  const edited = await app.store.getAlbum(app.albums[0].id);
  log('album-edited=' + edited.content.payload.text);

  // 3. 给相册补一张图片，点标记 -> 已有相册列表 -> 查看
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const context = canvas.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, 640, 480);
  gradient.addColorStop(0, '#2d4a53');
  gradient.addColorStop(1, '#c9a227');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 640, 480);
  const photoBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
  const photo = {
    id: 'smoke_photo',
    kind: 'image',
    name: '冒烟图.jpg',
    mime: 'image/jpeg',
    blob: photoBlob,
    width: 640,
    height: 480,
    createdAt: Date.now(),
  };
  await app.store.updateAlbum(
    { ...app.albums[0], mediaIds: [photo.id], coverMediaId: photo.id },
    [photo],
  );
  await app.reload();

  const point = app.markerLayer.toClient(
    spot.u * map.coordinateSize.width,
    spot.v * map.coordinateSize.height,
  );
  await app.onTap({ clientX: point.x, clientY: point.y - 22 });
  await waitFor(() => document.querySelector('.mh-album-row'));
  log('location-dialog-rows=' + document.querySelectorAll('.mh-album-row').length);
  document.querySelector('.mh-album-row').click();
  await waitFor(() => document.querySelector('.mh-viewer-cover'));
  log('viewer-opened=true');
  log('viewer-text=' + document.querySelector('.mh-viewer-text').textContent.trim());

  // 3b. 灯箱：点缩略图或封面放大，确认图片真的加载出来了
  log('viewer-images=' + document.querySelectorAll('.mh-viewer-media img').length);
  const zoomTarget = document.querySelector('.mh-viewer-media img') ?? document.querySelector('.mh-viewer-cover');
  zoomTarget?.click();
  await waitFor(() => document.querySelector('.mh-dialog[open] img.mh-lightbox-img'));
  await new Promise((resolve) => setTimeout(resolve, 400));
  const lightboxImage = document.querySelector('.mh-dialog[open] img.mh-lightbox-img');
  log('lightbox-loaded=' + (lightboxImage.naturalWidth > 0));
  await clickButton((button) => button.textContent.includes('返回'));
  await waitFor(() => document.querySelector('.mh-viewer-cover'));

  // 4. 导出备份
  const { blob, manifest: backup } = await exportBackup(app.store);
  log('backup-bytes=' + blob.size);
  log('backup-format=' + backup.format + '@' + backup.version);

  // 5. 同备份再导入 -> 冲突 -> 覆盖
  await app.importFile(new File([blob], 'backup.zip', { type: 'application/zip' }));
  await waitFor(() => dialogButtons().some((button) => button.textContent.includes('覆盖')));
  await clickButton((button) => button.textContent.includes('覆盖'));
  await new Promise((resolve) => setTimeout(resolve, 500));
  log('import-overwrite-albums=' + app.albums.length);

  // 6. 删除相册
  app.confirmDeleteAlbum(app.albums[0]);
  await waitFor(() => dialogButtons().some((button) => button.textContent.includes('删除')));
  await clickButton((button) => button.textContent.includes('删除'));
  await waitFor(() => app.albums.length === 0);
  log('albums-after-delete=' + app.albums.length);
  log('markers-after-delete=' + document.querySelectorAll('.mh-marker').length);

  // 7. 删除标记
  app.confirmDeleteMarker(spot);
  await waitFor(() => dialogButtons().some((button) => button.textContent.trim() === '删除'));
  await clickButton((button) => button.textContent.trim() === '删除');
  await waitFor(() => app.locations.length === 0);
  log('locations-after-delete=' + app.locations.length);
  log('empty-again=' + Boolean(document.querySelector('.mh-empty')));

  // 8. 空库导入备份
  await app.importFile(new File([blob], 'backup.zip', { type: 'application/zip' }));
  await waitFor(() => app.albums.length === 1);
  log('restored-albums=' + app.albums.length + '/' + app.locations.length);

  // 9. 封面
  const landmarkCover = await buildCover({
    manifest,
    manifestBase: base,
    location: app.locations[0],
    landmark: manifest.landmarks[0],
  });
  log('landmark-cover=' + (landmarkCover ? landmarkCover.blob.size : 'null'));
  const cropCover = await buildCover({ manifest, manifestBase: base, location: app.locations[0] });
  log('crop-cover=' + (cropCover ? cropCover.blob.size : 'null'));

  app.destroy();
  document.title = 'SMOKE_OK';
  log('done');
}

main().catch((error) => {
  log('ERROR ' + error.message + '\n' + (error.stack ?? ''));
  document.title = 'SMOKE_FAIL ' + error.message;
});
