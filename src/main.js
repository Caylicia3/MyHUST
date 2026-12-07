/**
 * src/main.js
 *
 * 入口：读数据 -> 建场景 -> 挂界面。
 * 界面部分（src/ui/）由 C 负责，还没交付，所以现在挂的是 A 的临时调试面板。
 */

import './style.css';
import { loadCampus } from './scene/loadCampus.js';
import { createBridge } from './bridge/index.js';
import { createDebugPanel } from './scene/debugPanel.js';

async function boot() {
  const container = document.getElementById('scene');
  const bootHint = document.getElementById('boot');

  try {
    const campus = await loadCampus();
    const bridge = createBridge({ container, campus });

    // TODO(C)：src/ui/index.js 交付后，把这一行换成
    // const ui = createUI({ bridge, store, campus });   // 见 CONTRACT.md 1.1
    const panel = createDebugPanel({ bridge, campus });

    await bridge.ready;
    bootHint?.remove();

    if (import.meta.env.DEV) {
      window.__hust = { bridge, campus, panel };
      console.info('[hust] 场景就绪', bridge.getStats());
    }
  } catch (error) {
    console.error(error);
    if (bootHint) {
      bootHint.textContent = `加载失败：${error.message}`;
      bootHint.style.color = '#a32d2d';
    }
  }
}

boot();
