import './app/styles.css';
import { connectMapShell } from './app/map-shell.js';
import { createCampusMap } from '../dev/ai-map-concept/campus-map.js';
import { createAlbumApp } from './album/album-app.js';
import { createClickSound } from './audio/audio.js';
import { mountMusicToggle } from './audio/music-toggle.js';
import { CAMPUS_MANIFEST, CAMPUS_MAP_URL } from './map-manifest.js';

// A 只做初始化与接线（协议 6.3）。
// 初始化顺序：容器就绪 → 地图清单 → createCampusMap → 外壳接线 → createAlbumApp。
// 卸载顺序：albumApp.destroy() → shell.destroy() → map.destroy()。

const container = document.querySelector('#map-container');
const browseContainer = document.querySelector('#browse-container');
const modalContainer = document.querySelector('#modal-container');
const header = document.querySelector('.mh-app-header');

let map = null;
let shell = null;
let albumApp = null;
let musicToggle = null;
let clickSound = null;
let stage = 'map';

// 音频与地图、相册互不依赖：地图或相册初始化失败时，背景音乐和点击音效照常工作。
try {
  if (header) musicToggle = mountMusicToggle(header);
  clickSound = createClickSound();
} catch (error) {
  musicToggle?.destroy();
  musicToggle = null;
  clickSound = null;
  console.error('MyHUST audio init failed:', error);
}
if (import.meta.env.DEV) window.myHUSTAudio = { musicToggle, clickSound };

function showError(message) {
  container.replaceChildren();
  const status = document.createElement('p');
  status.className = 'mh-app-map-status';
  status.setAttribute('role', 'alert');
  status.textContent = message;
  container.append(status);
}

try {
  map = await createCampusMap({ container, url: CAMPUS_MAP_URL });
  stage = 'shell';
  // A 的外壳只管理展开/收起；tap 全部留给 B。
  shell = connectMapShell({ map });
  stage = 'album';
  albumApp = await createAlbumApp({
    map,
    manifest: CAMPUS_MANIFEST,
    browseContainer,
    modalContainer,
    config: { assetBase: window.location.origin },
  });
  // 仅开发/验收使用，不参与业务逻辑。
  if (import.meta.env.DEV) window.myHUST = { map, shell, albumApp };
} catch (error) {
  // 任一模块初始化失败都退回干净状态并说明原因，不留半初始化页面，也不假装保存成功。
  albumApp?.destroy();
  shell?.destroy();
  map?.destroy();
  albumApp = shell = map = null;
  showError(stage === 'album' ? '相册功能暂时未能载入，请刷新页面重试。' : '地图暂时未能载入，请刷新页面重试。');
  console.error(`MyHUST init failed at stage "${stage}":`, error);
} finally {
  container.setAttribute('aria-busy', 'false');
}

window.addEventListener('pagehide', () => {
  // B 先卸载，避免它的监听和标记引用已销毁的地图节点。
  albumApp?.destroy();
  shell?.destroy();
  map?.destroy();
  musicToggle?.destroy();
  clickSound?.destroy();
  if (import.meta.env.DEV) {
    delete window.myHUST;
    delete window.myHUSTAudio;
  }
}, { once: true });
