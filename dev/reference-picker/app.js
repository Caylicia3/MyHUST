import { references } from './data.js';

const grid = document.querySelector('#reference-grid');
const searchInput = document.querySelector('#search-input');
const resultCount = document.querySelector('#results-count');
const selectedCount = document.querySelector('#selected-count');
const emptyState = document.querySelector('#empty-state');
const toast = document.querySelector('#toast');
const storageKey = 'myhust-motion-references-v1';
let activeFilter = 'all';
let toastTimer;
let selected;
try { selected = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]')); }
catch { selected = new Set(); }

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const saveSelection = () => {
  try { localStorage.setItem(storageKey, JSON.stringify([...selected])); } catch { /* Selection still works for this visit. */ }
};
function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2600);
}

function visibleReferences() {
  const query = searchInput.value.trim().toLowerCase();
  return references.filter(item => {
    const matchesFilter = activeFilter === 'all' || (activeFilter === 'selected' ? selected.has(item.id) : item.tags.includes(activeFilter));
    const haystack = `${item.rank} ${item.title} ${item.id} ${item.category} ${item.note}`.toLowerCase();
    return matchesFilter && (!query || haystack.includes(query));
  });
}

function cardTemplate(item) {
  const isSelected = selected.has(item.id);
  return `<article class="reference-card${isSelected ? ' is-selected' : ''}" data-id="${escapeHtml(item.id)}" data-video="${escapeHtml(item.video || '')}">
    <div class="reference-media">
      <span class="reference-number">${String(item.rank).padStart(2, '0')}</span>
      ${item.video ? '<span class="reference-motion">动态</span>' : ''}
      <a href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer" aria-label="在原站查看 ${escapeHtml(item.title)}">
        <img src="${escapeHtml(item.poster)}" alt="${escapeHtml(item.title)} 原始设计预览" loading="${item.rank <= 6 ? 'eager' : 'lazy'}" />
      </a>
    </div>
    <div class="reference-body">
      <div class="reference-heading"><h2>${escapeHtml(item.title)}</h2><div class="reference-badges">${item.rank <= 12 ? '<span class="priority-badge">优先</span>' : ''}<span>${escapeHtml(item.category)}</span></div></div>
      <p class="reference-id">${escapeHtml(item.id)}</p>
      <p class="reference-note">${escapeHtml(item.note)}</p>
      <div class="reference-actions"><a href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer">查看原站 ↗</a><button class="select-button" type="button" aria-pressed="${isSelected}">${isSelected ? '已加入' : '加入候选'}</button></div>
    </div>
  </article>`;
}

function wireVideo(card) {
  const source = card.dataset.video;
  if (!source || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const media = card.querySelector('.reference-media');
  card.addEventListener('mouseenter', async () => {
    let video = media.querySelector('video');
    if (!video) {
      video = document.createElement('video');
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'none';
      video.src = source;
      media.append(video);
    }
    try { await video.play(); card.classList.add('is-playing'); } catch { /* Original page remains available. */ }
  });
  card.addEventListener('mouseleave', () => {
    const video = media.querySelector('video');
    if (video) video.pause();
    card.classList.remove('is-playing');
  });
}

function render() {
  const items = visibleReferences();
  grid.innerHTML = items.map(cardTemplate).join('');
  resultCount.textContent = `显示 ${items.length} / ${references.length} 个`;
  selectedCount.textContent = `已选 ${selected.size}`;
  emptyState.hidden = items.length > 0;
  for (const card of grid.querySelectorAll('.reference-card')) {
    const id = card.dataset.id;
    card.querySelector('.select-button').addEventListener('click', () => {
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      saveSelection();
      render();
    });
    wireVideo(card);
  }
}

document.querySelectorAll('[data-filter]').forEach(button => {
  button.addEventListener('click', () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll('[data-filter]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    render();
  });
});
searchInput.addEventListener('input', render);

document.querySelector('#clear-selected').addEventListener('click', () => {
  if (!selected.size) { showToast('当前还没有已选样例。'); return; }
  selected.clear();
  saveSelection();
  render();
  showToast('已清空候选。');
});
document.querySelector('#copy-selected').addEventListener('click', async () => {
  const items = references.filter(item => selected.has(item.id));
  if (!items.length) { showToast('先加入至少一个候选样例。'); return; }
  const text = items.map(item => `${String(item.rank).padStart(2, '0')} ${item.title} (${item.id})\n${item.url}`).join('\n\n');
  try { await navigator.clipboard.writeText(text); }
  catch {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  showToast(`已复制 ${items.length} 个候选样例。`);
});

render();
