/**
 * 主题预览页的背景音乐开关与点击音效。
 *
 * 单独一个模块，不进 dev/graft/main.js —— 那个文件负责地图动效，红线，不加任何东西。
 * base 传 '../../'：本页在 /dev/graft/ 下，public/ 在站点根，相对当前文档解析。
 */

import { createClickSound } from '../../src/audio/audio.js';
import { mountMusicToggle } from '../../src/audio/music-toggle.js';

const BASE = '../../';

let toggle = null;
let click = null;
try {
  const end = document.querySelector('.mh-app-header-end');
  if (end) toggle = mountMusicToggle(end, { base: BASE });
  click = createClickSound({ base: BASE });
} catch (error) {
  toggle?.destroy();
  toggle = null;
  click = null;
  console.error('MyHUST audio init failed:', error);
}

window.addEventListener('pagehide', () => {
  toggle?.destroy();
  click?.destroy();
}, { once: true });

// 本页只在开发时用，直接挂出来方便在控制台里查状态。
window.myHUSTAudio = { musicToggle: toggle, clickSound: click };
