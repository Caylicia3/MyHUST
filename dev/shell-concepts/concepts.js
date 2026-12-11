import './concepts.css';
import { mountDemoMap } from '../../src/app/preview-map.js';
import { connectConceptMapShell } from './concept-map-shell.js';

const concepts = {
  1: {
    name: '暗金典藏',
    kicker: 'CAMPUS MEMORY ARCHIVE · 01',
    title: ['走过的地方，', '都有一段', '想留住的回忆。'],
    description: '把照片、文字和声音，留在熟悉的坐标。\n再回到这里，让记忆慢慢展开。',
    header: '校园里的片刻，值得收藏。',
    footnote: '炭灰与米金，让每一段回忆安静地沉淀。',
    visual: 'HUST · CAMPUS MEMORIES',
    visualFoot: '熟悉的校园，属于你的故事。',
    signature: 'MY HUST. MY STORIES.',
  },
  2: {
    name: '纸上校刊',
    kicker: 'THE HUST JOURNAL · 02',
    title: ['把校园日常，', '写成一期', '值得珍藏的校刊。'],
    description: '地图是版面，照片与声音是散落其间的报道。\n每一次回到这里，都像翻开旧纸页。',
    header: '记录普通日子，也记录校园时代。',
    footnote: '纸张、刊头与细线，组成一本校园记忆特刊。',
    visual: 'CAMPUS EDITION · VOL. 2026',
    visualFoot: '本期主题：那些不想忘记的坐标。',
    signature: 'PRINTED IN MEMORY.',
  },
  3: {
    name: '瑞士网格',
    kicker: 'MAP / MEMORY / SYSTEM · 03',
    title: ['一张地图，', '装下所有', '校园坐标。'],
    description: '直接、清晰、有秩序。用网格组织位置与故事，\n让地图本身成为页面的视觉中心。',
    header: '位置清晰，内容直接。',
    footnote: '粗字、硬边与高对比色，强调地图和动作。',
    visual: 'CAMPUS MAP — RIGHT SIDE',
    visualFoot: '固定画框 / 连续展开 / 同一实例',
    signature: 'STRUCTURE BEFORE DECORATION.',
  },
  4: {
    name: '数字夜游',
    kicker: 'HUST AFTER DARK · 04',
    title: ['当校园入夜，', '回忆仍然', '闪闪发光。'],
    description: '把熟悉的路线点亮，把声音留在夜色里。\n从某个坐标，重新进入那一天。',
    header: '校园离线，回忆在线。',
    footnote: '深蓝、冷光与微弱网格，构成夜间数字档案。',
    visual: 'LIVE CAMPUS MEMORY MAP',
    visualFoot: '信号已连接 / 记忆待读取',
    signature: 'MEMORIES NEVER GO OFFLINE.',
  },
  5: {
    name: '森系手账',
    kicker: 'CAMPUS FIELD NOTES · 05',
    title: ['把走过的路，', '夹进一本', '校园手账。'],
    description: '一片树影、一张合照、一段随口录下的声音，\n都可以轻轻贴进这本地图手账。',
    header: '慢慢走，也把风景留下。',
    footnote: '鼠尾草绿、奶油纸色与柔和圆角，留住日常温度。',
    visual: 'NOTES FROM THE GREEN CAMPUS',
    visualFoot: '今天也值得被好好收藏。',
    signature: 'GROWING WITH EVERY MEMORY.',
  },
};

const requested = new URLSearchParams(location.search).get('concept');
const id = Object.hasOwn(concepts, requested) ? requested : '1';
const concept = concepts[id];
document.body.dataset.concept = id;
document.title = `MyHUST · ${id.padStart(2, '0')} ${concept.name}`;
document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).getPropertyValue('--page-bg').trim();

for (const link of document.querySelectorAll('[data-concept-link]')) {
  if (link.dataset.conceptLink === id) link.setAttribute('aria-current', 'page');
  else link.removeAttribute('aria-current');
}

const setText = (selector, value) => { document.querySelector(selector).textContent = value; };
setText('#concept-kicker', concept.kicker);
concept.title.forEach((line, index) => setText(`#title-line-${index + 1}`, line));
setText('#concept-description', concept.description);
setText('#concept-header-note', concept.header);
setText('#concept-footnote', concept.footnote);
setText('#visual-caption', concept.visual);
setText('#visual-footnote', concept.visualFoot);
setText('#hero-signature', concept.signature);

const container = document.querySelector('#map-container');
try {
  const map = await mountDemoMap({ container });
  const shell = connectConceptMapShell({ map });
  window.addEventListener('pagehide', () => {
    shell.destroy();
    map.destroy();
  }, { once: true });
} catch (error) {
  container.replaceChildren();
  const message = document.createElement('p');
  message.className = 'concept-map-status';
  message.setAttribute('role', 'alert');
  message.textContent = '地图暂时未能载入，请刷新页面重试。';
  container.append(message);
  console.error('Concept map preview could not load:', error);
} finally {
  container.setAttribute('aria-busy', 'false');
}
