/**
 * 背景音乐开关按钮。
 *
 * 图标取自 Lucide（https://lucide.dev/，ISC 授权）官方静态包 lucide-static v1.90.0，
 * 路径原样内联，不经构建依赖。
 * 正在播放显示 volume-2（带声波），静音显示 volume-x（打叉）。
 * 两个图标都在 DOM 里，靠 CSS 切换显隐，避免每次换 innerHTML。
 */

import './styles.css';
import { createBackgroundMusic } from './audio.js';

// Lucide v1.90.0 · ISC License · https://lucide.dev/license
const ICON_VOLUME_2 = 'M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z';
const ICON_VOLUME_2_WAVES = ['M16 9a5 5 0 0 1 0 6', 'M19.364 18.364a9 9 0 0 0 0-12.728'];
const ICON_VOLUME_X = 'M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z';
const ICON_VOLUME_X_CROSS = ['m16.5 14.5 5-5', 'm16.5 9.5 5 5'];

const SVG_NS = 'http://www.w3.org/2000/svg';

function lucideIcon(className, paths) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', className);
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/**
 * 往容器里挂一个音乐开关，并接上背景音乐。
 *
 * 挂载后立刻尝试播放一次：只有用户之前显式关过（localStorage 记了 off）才不试。
 * 浏览器允许自动播放就直接出声；被策略拦截时静默失败，
 * 由 audio.js 里的首次手势监听在第一次点击或按键时补上。
 *
 * @param {HTMLElement} container 挂载位置（一般是页头）
 * @param {{ base?: string }} [options] base 用于非根目录页面定位 public/ 资源
 * @returns {{ music: object, button: HTMLButtonElement, destroy(): void }}
 */
export function mountMusicToggle(container, { base } = {}) {
  const music = createBackgroundMusic(base ? { base } : {});

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'mh-app-music-toggle';
  // 标记给音频模块识别：首次手势监听不应抢在按钮自己的 click 之前启动音乐。
  button.setAttribute('data-mh-music-toggle', '');

  // 两个图标都留在 DOM 里，靠 CSS 切换显隐，避免每次换 innerHTML。
  const on = lucideIcon('mh-app-music-icon is-on', [ICON_VOLUME_2, ...ICON_VOLUME_2_WAVES]);
  const off = lucideIcon('mh-app-music-icon is-off', [ICON_VOLUME_X, ...ICON_VOLUME_X_CROSS]);

  button.append(off, on);
  container.append(button);

  let last = null;
  const apply = ({ on: audible }) => {
    if (audible === last) return;
    last = audible;
    button.setAttribute('aria-pressed', String(audible));
    button.setAttribute('aria-label', audible ? '关闭背景音乐' : '开启背景音乐');
    button.title = audible ? '关闭背景音乐' : '开启背景音乐';
    button.classList.toggle('is-playing', audible);
  };

  const offChange = music.onChange(apply);
  const onClick = () => { music.toggle(); };
  button.addEventListener('click', onClick);

  // state.want 就是「用户没显式关过」，createBackgroundMusic 内部已读偏好。
  if (music.state.want) void music.start();

  return {
    music,
    button,
    destroy() {
      button.removeEventListener('click', onClick);
      offChange();
      music.destroy();
      button.remove();
    },
  };
}
