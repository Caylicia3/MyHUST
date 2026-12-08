import { createAlbumApp } from '../../src/album/album-app.js';
import { createDevMap } from './dev-map.js';
import { createDevManifest } from './dev-manifest.js';

const mapEl = document.querySelector('#map');
const browseEl = document.querySelector('#browse');
const modalEl = document.querySelector('#modal');
const resetBtn = document.querySelector('#reset');

const manifest = createDevManifest(new URL('.', location.href).href);
const map = await createDevMap({ container: mapEl, manifest });
const app = await createAlbumApp({
  map,
  manifest,
  browseContainer: browseEl,
  modalContainer: modalEl,
  config: { assetBase: new URL('.', location.href).href },
});

window.albumApp = app;
window.devMap = map;

resetBtn.addEventListener('click', async () => {
  if (!confirm('清空本地相册数据？')) return;
  app.destroy();
  indexedDB.deleteDatabase('myhust');
  location.reload();
});
