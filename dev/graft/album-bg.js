/**
 * 相册区背景：底部时间轴的年份与圆点。
 *
 * 年份范围和圆点位置都从**相册实际数据**里读 —— 有相册的年份亮一个三原色圆点，
 * 没有相册的年份只留刻度。相册数据变了就重画。
 *
 * 单独一个模块，不进 dev/graft/main.js（地图动效红线文件）。
 * 点阵大字「拾光」是纯 CSS（.mh-app-albums::after + mask），不需要 JS。
 */

// 三原色按包豪斯主题的轮转顺序：红 → 蓝 → 黄
const DOT_CLASSES = ['', 'is-blue', 'is-yellow'];

// 时间轴左右内缩：首尾标签用 translateX(-50%) 居中，中心正好落在 0 和 100% 时
// 一半会掉出视口被裁掉。留出这段内缩，首尾标签才完整可见。
const INSET = 32;

// 标签与圆点共用的定位：按年份比例落在内缩后的区间里。
function axisLeft(ratio) {
  return `calc(${INSET}px + (100% - ${INSET * 2}px) * ${ratio})`;
}

let timeline = null;
let observer = null;

function collectYears() {
  // 相册卡片上的日期是「2026/12/8 20:46」这种格式，从卡片里读，不依赖 B 的内部状态
  const nodes = document.querySelectorAll('#browse-container .mh-card');
  const years = new Map();
  for (const node of nodes) {
    const text = node.textContent ?? '';
    const match = text.match(/(19|20)\d{2}\/\d{1,2}\/\d{1,2}/);
    if (!match) continue;
    const year = Number(match[0].slice(0, 4));
    if (!Number.isFinite(year)) continue;
    years.set(year, (years.get(year) ?? 0) + 1);
  }
  return years;
}

function render() {
  if (!timeline) return;
  const years = collectYears();
  timeline.replaceChildren();

  if (!years.size) return;

  const sorted = [...years.keys()].sort((a, b) => a - b);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  // 首尾各留一年余量，让最早和最晚的圆点不贴边；跨度太小也至少铺三年
  const from = first - 1;
  const to = Math.max(last + 1, from + 3);
  const span = to - from;

  // 标签与圆点用**同一个定位公式**，标签靠 translateX(-50%) 居中 ——
  // 这样圆点永远正对标签中心，年份跨度变化时两者同步。
  for (let year = from; year <= to; year += 1) {
    const label = document.createElement('span');
    label.className = 'mh-album-timeline-label';
    label.textContent = String(year);
    label.style.left = axisLeft((year - from) / span);
    timeline.append(label);
  }

  // 有相册的年份亮一个三原色圆点，颜色按红 → 蓝 → 黄轮转
  let index = 0;
  for (const year of sorted) {
    const dot = document.createElement('i');
    dot.className = `mh-album-timeline-dot ${DOT_CLASSES[index % DOT_CLASSES.length]}`.trim();
    dot.style.left = axisLeft((year - from) / span);
    timeline.append(dot);
    index += 1;
  }
}

try {
  timeline = document.querySelector('#album-timeline');
  if (timeline) {
    render();
    // 相册列表是 B 模块运行时渲染的，新增/删除后要重画时间轴
    const browse = document.querySelector('#browse-container');
    if (browse) {
      observer = new MutationObserver(() => render());
      // characterData 必须开：B 模块若改成「原地改文本」而不是整块重渲染，
      // 只监听 childList 会漏掉日期变化，时间轴就不重画了。
      observer.observe(browse, { childList: true, subtree: true, characterData: true });
    }
  }
} catch (error) {
  console.error('MyHUST album background init failed:', error);
}

window.addEventListener('pagehide', () => observer?.disconnect(), { once: true });
