/**
 * 主题：用户 2026-12-11 选定「包豪斯几何」，2026-12-12 要求其余五套风格全部移除。
 *
 * 现在只有一套主题，所以不再需要切换条，也不再读 ?style=。
 * main.js 仍然 import initTheme（红线文件不改），这里保持同样的导出形状：
 * 链接 #theme-link 指向包豪斯主题表，同步 data-style 与 meta theme-color。
 */

/** 只剩这一套。 */
export const THEMES = [
  { id: '6', file: '6-bauhaus-geometric.css', name: '包豪斯几何', temp: '中性' },
];

const BASE = '/dev/styles/themes/';
const link = document.querySelector('#theme-link');

/** 默认风格：包豪斯几何。 */
export const DEFAULT_STYLE = '6';

function currentId() {
  return DEFAULT_STYLE;
}

/** 挂上主题样式表并同步浏览器 UI 颜色。返回主题对象。 */
export function applyTheme(id) {
  const theme = THEMES.find((t) => t.id === id) ?? THEMES[0];
  if (link) link.href = BASE + theme.file;
  document.documentElement.dataset.style = theme.id;
  return theme;
}

/** 主题表加载完成后再同步 meta theme-color —— 刚换 href 时计算样式可能还没更新。 */
function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--t-page').trim();
  if (bg) meta.setAttribute('content', bg);
}

export function initTheme() {
  const theme = applyTheme(currentId());
  if (link) link.addEventListener('load', syncThemeColor);
  syncThemeColor();
  return theme;
}
