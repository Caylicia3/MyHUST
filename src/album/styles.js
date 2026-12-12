/** 相册模块样式。只注入 .mh-* 前缀，不碰宿主页面；字体、留白跟"纸页 + 细线"的纪念册气质走。 */

export const ALBUM_STYLE_ID = 'mh-album-styles';

export const ALBUM_CSS = String.raw`
.mh-app, .mh-browse, .mh-dialog, .mh-toast {
  --mh-paper: #f7f2e6;
  --mh-paper-soft: #fcf8ee;
  --mh-ink: #3b362e;
  --mh-ink-soft: #5c564a;
  --mh-muted: #948b78;
  --mh-line: #e2d8c4;
  --mh-line-soft: #ece4d3;
  --mh-sage: #a6b79c;
  --mh-sage-deep: #6f8568;
  --mh-warm: #b79a6d;
  --mh-danger: #a4593f;
  font-family: "Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", serif;
  color-scheme: light;
  color: var(--mh-ink);
  -webkit-font-smoothing: antialiased;
}

/* ---------------------------------- 通用 --------------------------------- */

.mh-btn {
  font: inherit;
  font-size: 13px;
  letter-spacing: 0.08em;
  color: var(--mh-ink-soft);
  background: transparent;
  border: 1px solid var(--mh-line);
  border-radius: 999px;
  padding: 7px 16px;
  cursor: pointer;
  transition: color 0.18s ease, border-color 0.18s ease, background 0.18s ease;
}
.mh-btn:hover { color: var(--mh-ink); border-color: var(--mh-warm); background: rgba(255, 252, 244, 0.7); }
.mh-btn-primary { color: #f7f2e6; background: var(--mh-sage-deep); border-color: var(--mh-sage-deep); }
.mh-btn-primary:hover { color: #fdf9ef; background: #62775c; border-color: #62775c; }
.mh-btn-danger { color: var(--mh-danger); border-color: #ddc7bb; }
.mh-btn-danger:hover { color: #8d4531; border-color: #c08e7c; background: rgba(164, 89, 63, 0.06); }

.mh-app button, .mh-browse button { font-family: inherit; }

.mh-icon-btn {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid var(--mh-line);
  background: transparent;
  color: var(--mh-muted);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  transition: color 0.18s ease, border-color 0.18s ease;
}
.mh-icon-btn:hover { color: var(--mh-ink); border-color: var(--mh-warm); }

.mh-status { margin: 0 0 12px; font-size: 12px; letter-spacing: 0.1em; color: var(--mh-sage-deep); }
.mh-hint { margin: 10px 0; font-size: 12px; line-height: 1.8; color: var(--mh-muted); }
.mh-empty {
  padding: 40px 20px;
  text-align: center;
  font-size: 13px;
  line-height: 2;
  letter-spacing: 0.08em;
  color: var(--mh-muted);
}

.mh-eyebrow {
  margin: 0 0 4px;
  font-size: 11px;
  letter-spacing: 0.22em;
  color: var(--mh-warm);
}
.mh-chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0 18px; }
.mh-chip {
  display: inline-block;
  padding: 4px 12px;
  border: 1px solid var(--mh-line);
  border-radius: 999px;
  font-size: 11px;
  letter-spacing: 0.14em;
  color: var(--mh-ink-soft);
  background: rgba(255, 252, 244, 0.55);
}

/* --------------------------------- 浏览区 -------------------------------- */

.mh-browse { width: 100%; }
.mh-browse-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--mh-line-soft);
}
.mh-browse-title { margin: 0; font-size: 17px; font-weight: 500; letter-spacing: 0.2em; color: var(--mh-ink); }
.mh-browse-title span { font-size: 11px; letter-spacing: 0.16em; color: var(--mh-muted); margin-left: 8px; }
.mh-browse-tools { display: flex; gap: 8px; flex-wrap: wrap; }
.mh-browse-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(196px, 1fr)); gap: 26px 20px; margin-top: 22px; }

.mh-card {
  border: 0;
  padding: 0;
  background: transparent;
  text-align: left;
  font: inherit;
  color: var(--mh-ink);
  cursor: pointer;
}
.mh-card img {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  display: block;
  border-radius: 10px;
  filter: saturate(0.9);
  transition: filter 0.3s ease, transform 0.4s ease;
}
.mh-card:hover img { filter: saturate(1); transform: translateY(-3px); }
.mh-card-body { padding: 10px 2px 0; }
.mh-card-title { font-size: 15px; font-weight: 500; letter-spacing: 0.1em; margin: 0 0 5px; }
.mh-card-meta { margin: 0; font-size: 11px; letter-spacing: 0.14em; color: var(--mh-muted); }
.mh-card-text {
  margin: 7px 0 0;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--mh-ink-soft);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* --------------------------------- 弹窗外壳 ------------------------------- */

.mh-dialog {
  width: min(600px, calc(100vw - 32px));
  max-height: min(88vh, 900px);
  padding: 0;
  border: 1px solid var(--mh-line);
  border-radius: 16px;
  background: linear-gradient(180deg, var(--mh-paper-soft), var(--mh-paper) 70%);
  color: var(--mh-ink);
  box-shadow: 0 40px 90px rgba(58, 46, 30, 0.22);
  overflow: hidden;
}
.mh-dialog::backdrop {
  background: rgba(242, 233, 214, 0.66);
  backdrop-filter: blur(4px) saturate(0.9);
}
.mh-dialog[open] { display: flex; flex-direction: column; }

.mh-dialog-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 24px 26px 0;
}
.mh-dialog-title { margin: 0; font-size: 20px; font-weight: 500; letter-spacing: 0.14em; }
.mh-dialog-sub { margin: 7px 0 0; font-size: 11px; letter-spacing: 0.18em; color: var(--mh-muted); }
.mh-dialog-body { padding: 18px 26px 8px; overflow-y: auto; flex: 1; }
.mh-dialog-body::-webkit-scrollbar { width: 6px; }
.mh-dialog-body::-webkit-scrollbar-thumb { background: var(--mh-line); border-radius: 3px; }
.mh-dialog-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
  padding: 14px 26px 22px;
  border-top: 1px solid var(--mh-line-soft);
  background: rgba(255, 252, 244, 0.4);
}

/* --------------------------------- 地点列表 ------------------------------- */

.mh-album-list { list-style: none; margin: 0; padding: 0; }
.mh-album-list li + li { border-top: 1px solid var(--mh-line-soft); }
.mh-album-row {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 12px 2px;
  border: 0;
  background: transparent;
  font: inherit;
  color: var(--mh-ink);
  text-align: left;
  cursor: pointer;
}
.mh-thumb { width: 56px; height: 56px; object-fit: cover; border-radius: 8px; flex: none; }
.mh-album-row-title { font-size: 15px; letter-spacing: 0.08em; }
.mh-album-row-meta { margin-top: 4px; font-size: 11px; letter-spacing: 0.1em; color: var(--mh-muted); }
.mh-chevron { margin-left: auto; color: var(--mh-line); font-size: 18px; }
.mh-album-row:hover .mh-chevron { color: var(--mh-warm); }

/* --------------------------------- 编辑器 -------------------------------- */

.mh-field { margin: 0 0 18px; }
.mh-editor-cover { display:flex; align-items:center; flex-wrap:wrap; gap:16px; }
.mh-editor-cover-image, .mh-editor-cover-empty { width:132px; height:132px; flex-shrink:0; border:1px solid #8885; border-radius:8px; background:#f4f1ea; }
.mh-editor-cover-image { display:block; object-fit:contain; }
.mh-editor-cover-empty { display:grid; place-items:center; }
.mh-editor-cover-controls { flex:1; min-width:180px; }
.mh-field > label {
  display: block;
  margin-bottom: 7px;
  font-size: 11px;
  letter-spacing: 0.18em;
  color: var(--mh-muted);
}
.mh-input, .mh-textarea {
  width: 100%;
  box-sizing: border-box;
  font: inherit;
  font-size: 14px;
  color: var(--mh-ink);
  background: rgba(255, 252, 244, 0.75);
  border: 1px solid var(--mh-line);
  border-radius: 8px;
  padding: 10px 12px;
  outline: none;
  transition: border-color 0.18s ease, background 0.18s ease;
}
.mh-textarea { min-height: 132px; line-height: 1.9; resize: vertical; }
.mh-input:focus, .mh-textarea:focus { border-color: var(--mh-sage); background: #fffdf6; }
.mh-input::placeholder, .mh-textarea::placeholder { color: #b3aa97; }

.mh-media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; margin: 6px 0 18px; }
.mh-media-tile {
  position: relative;
  border: 1px solid var(--mh-line);
  border-radius: 10px;
  padding: 6px;
  background: rgba(255, 252, 244, 0.6);
}
.mh-media-tile img { width: 100%; height: 110px; object-fit: cover; border-radius: 7px; display: block; }
.mh-media-tile audio { width: 100%; }
.mh-tile-remove {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 0;
  background: rgba(59, 54, 46, 0.55);
  color: #f7f2e6;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
}
.mh-tile-label { font-size: 11px; color: var(--mh-muted); padding: 6px 2px 2px; }
.mh-cover-badge {
  position: absolute;
  left: 12px;
  top: 12px;
  background: var(--mh-sage-deep);
  color: #f7f2e6;
  font-size: 10px;
  letter-spacing: 0.16em;
  padding: 3px 9px;
  border-radius: 999px;
}

/* --------------------------------- 查看器 -------------------------------- */

.mh-viewer-cover {
  width: 100%;
  max-height: 260px;
  object-fit: cover;
  display: block;
  border-radius: 10px;
  margin-bottom: 16px;
}
.mh-viewer-cover.mh-zoomable { cursor: zoom-in; }
.mh-viewer-meta { margin: 12px 0 0; font-size: 11px; letter-spacing: 0.16em; color: var(--mh-muted); }
.mh-viewer-text { font-size: 15px; line-height: 1.95; white-space: pre-wrap; margin: 0; }
.mh-entry {
  margin: 16px 0 20px;
  padding-left: 16px;
  border-left: 1px solid var(--mh-line);
}
.mh-entry-head { margin: 0 0 7px; font-size: 11px; letter-spacing: 0.14em; color: var(--mh-muted); }
.mh-viewer-media { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 10px; }
.mh-viewer-media img {
  width: 100%;
  height: 150px;
  object-fit: cover;
  border-radius: 8px;
  display: block;
  cursor: zoom-in;
  filter: saturate(0.92);
  transition: filter 0.25s ease;
}
.mh-viewer-media img:hover { filter: saturate(1.05); }
.mh-viewer-media audio { width: 100%; }
.mh-audio-card { border: 1px solid var(--mh-line-soft); border-radius: 8px; padding: 10px; background: rgba(255, 252, 244, 0.55); }
.mh-lightbox-img { display: block; max-width: 100%; max-height: 70vh; border-radius: 8px; }

/* --------------------------------- 地图标记 ------------------------------- */

/* 标记在 SVG 里，取不到 .mh-app 上的变量，这里写死同色 */
.mh-marker-pin { fill: #6f8568; stroke: #f8f3e7; stroke-width: 1.6; }
.mh-marker-dot { fill: #f8f3e7; }

/* --------------------------------- 轻提示 -------------------------------- */

.mh-toast {
  position: fixed;
  left: 50%;
  bottom: 32px;
  transform: translateX(-50%) translateY(8px);
  padding: 10px 20px;
  border-radius: 999px;
  background: rgba(59, 54, 46, 0.92);
  color: #f7f2e6;
  font-size: 12px;
  letter-spacing: 0.1em;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.25s ease, transform 0.25s ease;
  z-index: 9999;
}
.mh-toast[data-show="true"] { opacity: 1; transform: translateX(-50%) translateY(0); }
`;

/**
 * 把样式挂进文档（只挂一次）。宿主页面已有同名节点时会复用。
 * @param {Document} [doc]
 */
export function injectStyles(doc = document) {
  if (doc.getElementById(ALBUM_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = ALBUM_STYLE_ID;
  style.textContent = ALBUM_CSS;
  doc.head.appendChild(style);
}
