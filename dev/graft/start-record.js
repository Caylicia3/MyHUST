/**
 * 「开始记录」：把 B 相册模块的建相册流程接到页头那个按钮上。
 *
 * 流程（与 B 模块空状态文案「展开地图后，点一个位置就能开始记录」完全一致）：
 *   点「开始记录」→ 地图展开全屏 → 顶部提示「点地图上任意位置，开始记录」
 *                → 你在地图上点一下 → B 的 onTap 接手，弹出「新建相册」窗口
 *
 * 单独一个模块，**不进 dev/graft/main.js** —— 那个文件负责地图动效，红线，一个字节都不改。
 * 展开全屏靠点击页面已有的 #map-expand 按钮：main.js 在那个按钮上挂了 openFullscreen，
 * 所以这里只要 dispatch 一个 click，行为与用户自己点「展开全屏」完全相同。
 *
 * 提示条挂在 #map-overlay 里（那个节点 main.js 展开时不会清空，只会 append 地图层），
 * 所以全屏期间它跟着覆盖层一起显示，不需要任何滚动联动。
 */

const HINT_ID = 'mh-start-hint';

let trigger = null;
let expand = null;
let overlay = null;
let hint = null;
let hideTimer = 0;
let onTriggerClick = null;
let observer = null;

function removeHint() {
  if (hint) { hint.remove(); hint = null; }
}

function showHint() {
  removeHint();
  if (!overlay) return;
  hint = document.createElement('p');
  hint.id = HINT_ID;
  hint.className = 'mh-start-hint';
  hint.setAttribute('role', 'status');
  hint.textContent = '点地图上任意位置，开始记录';
  overlay.append(hint);
}

/** 展开后给个宽裕的时限；用户一旦点地图，B 的弹窗出现，提示就没用了。 */
function scheduleHide() {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(removeHint, 12000);
}

try {
  trigger = document.querySelector('#start-record');
  expand = document.querySelector('#map-expand');
  overlay = document.querySelector('#map-overlay');

  if (trigger && expand && overlay) {
    onTriggerClick = (event) => {
      // 拦掉原来的锚点跳转（href="#map-section"）：我们要的是展开地图，不是滚回顶部。
      event.preventDefault();
      // 已经在全屏里就只把提示摆出来，不再触发一次展开。
      if (!overlay.classList.contains('is-open')) expand.click();
      showHint();
      scheduleHide();
    };
    trigger.addEventListener('click', onTriggerClick);
    // 全屏关掉后提示条跟着撤掉，不留在页面上。
    // 用 MutationObserver 盯 is-open，而不是 transitionend —— 无头环境和不透明度为 0 时
    // transitionend 不一定派发，实测 Esc 关闭后提示条会残留在页面上。
    observer = new MutationObserver(() => {
      if (!overlay.classList.contains('is-open')) removeHint();
    });
    observer.observe(overlay, { attributes: true, attributeFilter: ['class'] });
  }
} catch (error) {
  console.error('MyHUST start-record init failed:', error);
}

window.addEventListener('pagehide', () => {
  clearTimeout(hideTimer);
  removeHint();
  observer?.disconnect();
  if (trigger && onTriggerClick) trigger.removeEventListener('click', onTriggerClick);
}, { once: true });
