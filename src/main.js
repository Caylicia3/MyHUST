import './app/styles.css';
import { connectMapShell } from './app/map-shell.js';
import { mountDemoMap } from './app/preview-map.js';

// A 只做初始化与接线（协议 6.3）。占位地图仅用于本页面预览；C/B 交付后按下面两行替换，
// 其余顺序与销毁逻辑不变：
//   import { createCampusMap } from './map/index.js';   // C：src/map/
//   import { createAlbumApp } from './album/index.js';  // B：src/album/
// 初始化顺序：容器就绪 → 加载 C 的清单 → createCampusMap → 外壳接线 → createAlbumApp。
// 卸载顺序：albumApp.destroy() → shell.destroy() → map.destroy()。

const container = document.querySelector('#map-container');
const browseContainer = document.querySelector('#browse-container');
const modalContainer = document.querySelector('#modal-container');

let map = null;
let shell = null;
let albumApp = null;
let stage = 'map';

function showError(message) {
  container.replaceChildren();
  const status = document.createElement('p');
  status.className = 'mh-app-map-status';
  status.setAttribute('role', 'alert');
  status.textContent = message;
  container.append(status);
}

try {
  // 1. 正式接入：const manifest = await loadManifest('campus/manifest.json');
  // 2. 正式接入：map = await createCampusMap({ container, manifest });
  map = await mountDemoMap({ container });
  // 3. A 的外壳只响应 expand-request，不在地图上加任何点击监听；tap 全部留给 B。
  shell = connectMapShell({ map });
  // 4. 正式接入：albumApp = await createAlbumApp({ map, manifest, browseContainer, modalContainer, config });
  stage = 'album';
} catch (error) {
  // 任一模块初始化失败都退回干净状态并说明原因，不留半初始化页面，也不假装保存成功。
  albumApp?.destroy();
  shell?.destroy();
  map?.destroy();
  albumApp = shell = map = null;
  showError(stage === 'map' ? '地图暂时未能载入，请刷新页面重试。' : '相册功能暂时未能载入，请刷新页面重试。');
  console.error(`MyHUST init failed at stage "${stage}":`, error);
} finally {
  container.setAttribute('aria-busy', 'false');
}

window.addEventListener('pagehide', () => {
  // B 先卸载，避免它的监听和标记引用已销毁的地图节点。
  albumApp?.destroy();
  shell?.destroy();
  map?.destroy();
}, { once: true });
