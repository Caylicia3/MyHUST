/**
 * src/scene/debugPanel.js
 *
 * ⚠️ 临时调试面板，不是正式界面。
 * C 交付 src/ui/index.js 之后，main.js 里换掉这一层即可，这个文件整份删除。
 * 它只做三件事：把 bridge.getLabels() 画成图三那种白色圆角标签、几个氛围切换按钮、FPS。
 */

const STYLE = `
.dbg-labels { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.dbg-label {
  position: absolute; left: 0; top: 0;
  display: flex; align-items: center; gap: 5px;
  padding: 4px 9px 4px 7px;
  background: #fff; border: 0.5px solid rgba(0,0,0,.12); border-radius: 999px;
  font: 12px/1.2 -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  color: #2c2c2a; white-space: nowrap;
  transform: translate3d(-9999px, -9999px, 0);
  will-change: transform;
  transition: opacity .18s ease;
}
.dbg-label[data-hi="1"] { background: #fff6ea; border-color: rgba(186,117,23,.5); color: #633806; }
.dbg-dot { width: 5px; height: 5px; border-radius: 50%; background: #888780; flex: none; }
.dbg-label[data-hi="1"] .dbg-dot { background: #ba7517; }
.dbg-badge {
  position: absolute; left: 16px; top: 16px;
  padding: 5px 10px; border-radius: 8px;
  background: rgba(255,255,255,.86); border: 0.5px solid rgba(0,0,0,.12);
  font: 11px/1.2 -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  color: #5f5e5a; letter-spacing: .02em;
}
.dbg-bar {
  position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%);
  display: flex; align-items: center; gap: 6px;
  padding: 7px 10px; border-radius: 999px;
  background: #fff; border: 0.5px solid rgba(0,0,0,.12);
  font: 12px/1 -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}
.dbg-bar button {
  border: 0; background: #f4f3ef; color: #2c2c2a;
  padding: 6px 10px; border-radius: 999px; cursor: pointer;
  font: inherit; transition: background .15s ease;
}
.dbg-bar button:hover { background: #e9e7df; }
.dbg-bar button[data-on="1"] { background: #2c2c2a; color: #fff; }
.dbg-sep { width: 1px; height: 16px; background: rgba(0,0,0,.1); }
.dbg-fps { color: #888780; padding: 0 4px; font-variant-numeric: tabular-nums; }
`;

export function createDebugPanel({ bridge }) {
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.appendChild(style);

  const labelsLayer = document.createElement('div');
  labelsLayer.className = 'dbg-labels';

  const badge = document.createElement('div');
  badge.className = 'dbg-badge';
  badge.textContent = '临时调试面板 · C 的 UI 到位后删除';

  const bar = document.createElement('div');
  bar.className = 'dbg-bar';
  bar.innerHTML = `
    <button data-act="view:3d" data-on="1">3D</button>
    <button data-act="view:top">俯视</button>
    <span class="dbg-sep"></span>
    <button data-act="season:summer" data-on="1">夏</button>
    <button data-act="season:autumn">秋</button>
    <button data-act="season:dusk">黄昏</button>
    <button data-act="season:night">夜</button>
    <span class="dbg-sep"></span>
    <button data-act="zoom:in">+</button>
    <button data-act="zoom:out">−</button>
    <button data-act="reset">复位</button>
    <span class="dbg-fps">-- FPS</span>
  `;

  document.body.append(labelsLayer, badge, bar);

  const fpsEl = bar.querySelector('.dbg-fps');
  const nodeById = new Map();

  bar.addEventListener('click', (event) => {
    const act = event.target.closest('button')?.dataset.act;
    if (!act) return;
    const [kind, value] = act.split(':');
    if (kind === 'view') {
      bridge.setViewMode(value);
      bar.querySelectorAll('[data-act^="view:"]').forEach((b) => (b.dataset.on = b === event.target.closest('button') ? '1' : '0'));
    } else if (kind === 'season') {
      bridge.setSeason(value);
      bar.querySelectorAll('[data-act^="season:"]').forEach((b) => (b.dataset.on = b === event.target.closest('button') ? '1' : '0'));
    } else if (kind === 'zoom') {
      bridge.zoomBy(value === 'in' ? 1 : -1);
    } else if (kind === 'reset') {
      bridge.resetView();
    }
  });

  let frames = 0;
  let lastFpsAt = performance.now();
  let rafId = 0;

  function renderLabels() {
    const labels = bridge.getLabels();
    const seen = new Set();

    for (const label of labels) {
      seen.add(label.id);
      let node = nodeById.get(label.id);
      if (!node) {
        node = document.createElement('div');
        node.className = 'dbg-label';
        node.innerHTML = '<span class="dbg-dot"></span><span class="dbg-name"></span>';
        node.querySelector('.dbg-name').textContent = label.name;
        node.dataset.id = label.id;
        labelsLayer.appendChild(node);
        nodeById.set(label.id, node);
      }
      const nameEl = node.querySelector('.dbg-name');
      if (nameEl.textContent !== label.name) nameEl.textContent = label.name;

      if (!label.visible || label.crowded) {
        node.style.opacity = '0';
        node.style.transform = 'translate3d(-9999px, -9999px, 0)';
        continue;
      }
      node.style.opacity = '1';
      node.style.transform = `translate3d(${label.screenX}px, ${label.screenY}px, 0) translate(-50%, -100%)`;
      node.dataset.hi = label.highlighted ? '1' : '0';
    }

    for (const [id, node] of nodeById) {
      if (!seen.has(id)) {
        node.remove();
        nodeById.delete(id);
      }
    }
  }

  function tick(now) {
    rafId = requestAnimationFrame(tick);
    renderLabels();
    frames += 1;
    if (now - lastFpsAt > 500) {
      fpsEl.textContent = `${Math.round((frames * 1000) / (now - lastFpsAt))} FPS`;
      frames = 0;
      lastFpsAt = now;
    }
  }
  rafId = requestAnimationFrame(tick);

  return {
    destroy() {
      cancelAnimationFrame(rafId);
      labelsLayer.remove();
      badge.remove();
      bar.remove();
      style.remove();
      nodeById.clear();
    },
  };
}
