import { createCampusMap } from './campus-map.js';
import { createAlbumApp } from '../album/album-app.js';
import { CAMPUS_MANIFEST, CAMPUS_MAP_URL } from '../map-manifest.js';
import { initTheme } from './theme.js';
import { seedDemoAlbums } from '../album/demo-albums.js';

// 初始化唯一的包豪斯主题。
initTheme();

// 地图资源：assets/ 下的正式 SVG。
const MAP_URL = CAMPUS_MAP_URL;

// 取景锚点：两个取景框都以梧桐语问学中心为中心，过渡时中心不动、只等比缩放。
// 框高由当前面板比例自动决定（见 apply），所以地图永远不会被拉伸变形。
const ANCHOR = { cx: 676, cy: 890 };
// 内嵌态内容框（图二）：喻园餐厅 → 东八楼，中国邮政 → 华中科技大学
// 宽度取 784.3 → 1440×459 面板下框高 250，底部署名条约 40px，框内留够余量，东八楼不会被挡住
const FRAME_SMALL = { ...ANCHOR, w: 784.3 };
// 撑满态内容框（图一）：喻家山绿道 → 东五楼，西北门 → C721/C723 栋
// 宽度必须大于内嵌态框宽，否则滚动后看到的范围反而变窄
const FRAME_LARGE = { ...ANCHOR, w: 840 };
// 全屏取景：完整地图本体，去掉顶部标题带与左右边距，保留下方图例与署名
const VIEW_FULL = [41, 176, 1638, 1323];
// 地图元素是容器的几倍大，必须与 styles.css 里的 200% 保持一致
const MAP_SCALE = 2;

// 滚动驱动参数
const EXPAND = 1;        // 用多少视口高度的滚动完成撑开
const EASE = 1.4;        // 起步慢、后段快，与样例一致
const SIDE_START = 0.6;  // 侧边留白与圆角从进度 60% 才开始收
const FADE = 0.5;        // 标题区在进度 50% 前淡出
const DRIFT = 3;         // 标题区淡出时上移多少 svh
const SIDE_W = 48;       // 侧边遮罩固定宽度，靠 transform 滑出画面
const CORNER = 10;       // 圆角缺角片的基准半径
const HEADER_RETURN = 60; // 地图完全滚出视口之后，再用多少像素滚动把页头放回来

const sticky = document.querySelector('.mh-app-stage-sticky');
let map = null;

// 撑满态的 viewBox：宽高比取容器比例，宽度就是图一内容框的宽度。
// 地图元素始终按这个 viewBox 栅格化，滚动时只改 transform，所以全程不重绘。
function largeViewBox() {
  const W = sticky.clientWidth || 1;
  const H = sticky.clientHeight || 1;
  const w = FRAME_LARGE.w;
  const h = (w * H) / W;
  return [FRAME_LARGE.cx - w / 2, FRAME_LARGE.cy - h / 2, w, h];
}

function readStart() {
  const cs = getComputedStyle(sticky);
  const num = (name, fallback) => {
    const value = parseFloat(cs.getPropertyValue(name));
    return Number.isFinite(value) ? value : fallback;
  };
  return {
    top: num('--frame-top-start', 49),
    x: num('--frame-x-start', 0.7),
    radius: num('--frame-radius-start', 10)
  };
}

// 滚动驱动：地图面板从下方一块圆角面板向上撑满视口，撑满后钉住不动，直到舞台滚完。
// 面板撑满的同时，取景从图二平滑过渡到图一；地图层始终完整存在，滚动只移动遮罩与地图的 transform。
function connectStageScroll() {
  const stage = document.querySelector('.mh-app-stage');
  const cover = document.querySelector('#map-cover');
  const coverL = document.querySelector('#map-cover-left');
  const coverR = document.querySelector('#map-cover-right');
  const cornerL = document.querySelector('#map-corner-left');
  const cornerR = document.querySelector('#map-corner-right');
  const intro = document.querySelector('#intro');
  const header = document.querySelector('.mh-app-header');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let frameId = 0;
  let start = readStart();
  let busy = false; // 全屏期间不驱动遮罩

  function apply(progress, stageRect) {
    const p = Math.pow(progress, EASE);
    const side = Math.min(1, Math.max(0, (progress - SIDE_START) / (1 - SIDE_START)));
    const fade = Math.min(1, progress / FADE);
    const H = sticky.clientHeight;
    const W = sticky.clientWidth;
    const top = ((1 - p) * start.top / 100) * H;
    const x = ((1 - side) * start.x / 100) * W;
    const k = ((1 - side) * start.radius) / CORNER;

    cover.style.transform = `translateY(${(top - H).toFixed(2)}px)`;
    coverL.style.transform = `translateX(${(x - SIDE_W).toFixed(2)}px)`;
    coverR.style.transform = `translateX(${(SIDE_W - x).toFixed(2)}px)`;
    cornerL.style.transform = `translate(${x.toFixed(2)}px, ${top.toFixed(2)}px) scale(${k.toFixed(4)})`;
    cornerR.style.transform = `translate(${(W - x - CORNER).toFixed(2)}px, ${top.toFixed(2)}px) scale(${k.toFixed(4)})`;

    intro.style.opacity = (1 - fade).toFixed(3);
    intro.style.transform = `translateY(${(-fade * DRIFT).toFixed(3)}svh)`;
    intro.style.pointerEvents = fade >= 1 ? 'none' : '';

    // 页头：面板上边缘升进页头区域时同步淡出，避免页头文字直接叠在地图上；
    // 等地图整体滚出视口之后才放回来，所以两者不会同时出现在同一块地方。
    const headerH = header.offsetHeight;
    const covered = Math.min(1, Math.max(0, top / Math.max(1, headerH)));
    const gone = Math.min(1, Math.max(0, (stageRect.bottom + HEADER_RETURN) / HEADER_RETURN));
    const shown = Math.max(covered, 1 - gone);
    header.style.opacity = shown.toFixed(3);
    header.style.transform = `translateY(${(-(1 - shown) * headerH * 0.5).toFixed(2)}px)`;
    header.style.pointerEvents = shown <= 0 ? 'none' : '';

    // 取景过渡：面板始终铺满宽度，缩放按对数插值（放大速度观感均匀），中心固定在梧桐语问学中心。
    // 框宽 = W / K，框高 = 面板高 / K，所以框的高宽比永远等于面板比例，地图不会被拉伸。
    const surface = map?.surface;
    if (surface) {
      const [bx, by, bw] = largeViewBox();
      const k0 = W / FRAME_SMALL.w;   // 嵌入态：图二内容框铺满面板宽度
      const k1 = W / FRAME_LARGE.w;   // 撑满态：图一内容框铺满视口宽度
      const K = k0 * Math.pow(k1 / k0, p);
      const cx = FRAME_SMALL.cx + (FRAME_LARGE.cx - FRAME_SMALL.cx) * p;
      const cy = FRAME_SMALL.cy + (FRAME_LARGE.cy - FRAME_SMALL.cy) * p;
      const py = top + (H - top) / 2;
      const raster = (W * MAP_SCALE) / bw;  // 地图元素当前的栅格化分辨率（像素/地图单位）
      const s = K / raster;
      const tx = (bx - cx + W / 2 / K) * K;
      const ty = (by - cy + py / K) * K;
      surface.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${s.toFixed(4)})`;
    }
  }

  function clear() {
    for (const el of [cover, coverL, coverR, cornerL, cornerR, intro, header]) el.removeAttribute('style');
    map?.surface.removeAttribute('style');
  }

  function update() {
    frameId = 0;
    if (busy) return;
    if (reduceMotion.matches) { clear(); stage.dataset.phase = 'static'; return; }
    const rect = stage.getBoundingClientRect();
    const progress = Math.min(1, Math.max(0, -rect.top) / (innerHeight * EXPAND));
    apply(progress, rect);
    stage.dataset.phase = progress >= 1 ? 'pinned' : 'expanding';
  }

  function requestUpdate() { if (!frameId) frameId = requestAnimationFrame(update); }
  function onResize() {
    start = readStart();
    if (!busy && map) map.setFrame({ type: 'fixed', viewBox: largeViewBox() });
    requestUpdate();
  }

  update();
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', onResize);
  reduceMotion.addEventListener('change', requestUpdate);
  return {
    setBusy(value) { busy = value; if (!value) requestUpdate(); },
    refresh: requestUpdate,
    destroy() {
      cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', requestUpdate);
      window.removeEventListener('resize', onResize);
      reduceMotion.removeEventListener('change', requestUpdate);
    }
  };
}

const stageScroll = connectStageScroll();
window.addEventListener('pagehide', () => stageScroll.destroy(), { once: true });

// 全屏：内嵌与全屏共用同一个 #map-layer 节点，展开只移动节点、换取景，不重建地图。
// 拖动缩放由地图模块负责；内嵌态关掉交互，滚轮留给页面滚动。
function connectFullscreen(instance) {
  const layer = document.querySelector('#map-layer');
  const overlay = document.querySelector('#map-overlay');
  const back = document.querySelector('#map-back');
  const expand = document.querySelector('#map-expand');
  const home = layer.parentElement;
  let open = false;
  let returnFocus = null;

  function openFullscreen() {
    if (open) return;
    open = true;
    returnFocus = document.activeElement;
    overlay.append(layer);
    overlay.hidden = false;
    overlay.classList.add('is-open');
    document.documentElement.classList.add('mh-app-lock');
    stageScroll.setBusy(true);
    instance.setFrame({ type: 'fit', rect: VIEW_FULL });
    instance.setInteraction(true);
    back.focus({ preventScroll: true });
  }

  function closeFullscreen() {
    if (!open) return;
    open = false;
    instance.setInteraction(false);
    home.append(layer);
    overlay.classList.remove('is-open');
    overlay.hidden = true;
    document.documentElement.classList.remove('mh-app-lock');
    instance.setFrame({ type: 'fixed', viewBox: largeViewBox() });
    stageScroll.setBusy(false);
    if (returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
  }

  const offExpand = instance.on('expand-request', () => (open ? closeFullscreen() : openFullscreen()));
  const onKeydown = (event) => {
    if (event.key === 'Escape' && open) { event.preventDefault(); closeFullscreen(); }
  };
  const onExpandClick = () => openFullscreen();
  const onBackClick = () => closeFullscreen();
  const onResize = () => { if (open) instance.resize(); };

  document.addEventListener('keydown', onKeydown);
  expand.addEventListener('click', onExpandClick);
  back.addEventListener('click', onBackClick);
  window.addEventListener('resize', onResize);

  return {
    open: openFullscreen,
    close: closeFullscreen,
    destroy() {
      offExpand();
      document.removeEventListener('keydown', onKeydown);
      expand.removeEventListener('click', onExpandClick);
      back.removeEventListener('click', onBackClick);
      window.removeEventListener('resize', onResize);
    }
  };
}

const container = document.querySelector('#map-container');
const browseContainer = document.querySelector('#browse-container');
const modalContainer = document.querySelector('#modal-container');
let fullscreen = null;
let albumApp = null;
try {
  map = await createCampusMap({ container, url: MAP_URL });
  map.setFrame({ type: 'fixed', viewBox: largeViewBox() });
  map.setInteraction(false);
  stageScroll.refresh();
  fullscreen = connectFullscreen(map);
  window.addEventListener('pagehide', () => fullscreen.destroy(), { once: true });
  // B 的相册模块：标记层挂在 map.overlay 上，浏览区挂在 #browse-container
  await seedDemoAlbums({ manifest: CAMPUS_MANIFEST, base: import.meta.env.BASE_URL }).catch((error) => {
    console.warn('示例相册未能载入，仍可正常创建相册：', error);
  });
  albumApp = await createAlbumApp({ map, manifest: CAMPUS_MANIFEST, browseContainer, modalContainer });
  window.addEventListener('pagehide', () => albumApp.destroy(), { once: true });
} catch (error) {
  container.replaceChildren();
  const message = document.createElement('p');
  message.className = 'mh-app-map-status';
  message.setAttribute('role', 'alert');
  message.textContent = '地图暂时未能载入，请刷新页面重试。';
  container.append(message);
  console.error('Map could not load:', error);
} finally {
  container.setAttribute('aria-busy', 'false');
}

// 「探索地图」按钮：滚到地图刚好撑满的位置。
const explore = document.querySelector('#explore-map');
const onExplore = () => {
  const stage = document.querySelector('.mh-app-stage');
  const top = stage.getBoundingClientRect().top + window.scrollY + window.innerHeight * EXPAND;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top, behavior: calm ? 'auto' : 'smooth' });
};
explore.addEventListener('click', onExplore);
window.addEventListener('pagehide', () => explore.removeEventListener('click', onExplore), { once: true });
