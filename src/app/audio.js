/** 页面背景音乐开关与点击音效。 */

import { createClickSound } from '../audio/audio.js';
import { mountMusicToggle } from '../audio/music-toggle.js';

const BASE = import.meta.env.BASE_URL;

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
if (import.meta.env.DEV) window.myHUSTAudio = { musicToggle: toggle, clickSound: click };
