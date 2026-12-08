/** B 模块全部样式：只作用于 .mh-*，不写全站 body/button/img 规则。 */
export const ALBUM_CSS = `
.mh-markers { pointer-events: none; }
.mh-marker-pin { fill: #2f4b8f; stroke: #f7f1e3; stroke-width: 2.5; }
.mh-marker-dot { fill: #f7f1e3; }

.mh-dialog {
  --mh-paper: #f7f1e3;
  --mh-ink: #2c2a26;
  --mh-muted: #7a7365;
  --mh-line: #d9cdb6;
  --mh-blue: #2f4b8f;
  --mh-red: #a8443a;
  width: min(860px, 92vw);
  max-height: 86vh;
  padding: 0;
  border: 1px solid var(--mh-line);
  border-radius: 16px;
  background: var(--mh-paper);
  color: var(--mh-ink);
  box-shadow: 0 24px 80px rgba(30, 26, 20, 0.28);
  overflow: hidden;
  font-family: "Noto Serif SC", "Songti SC", "SimSun", serif;
}
.mh-dialog::backdrop { background: rgba(24, 20, 14, 0.42); backdrop-filter: blur(2px); }
.mh-dialog[open] { display: flex; flex-direction: column; }
.mh-dialog-head {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 18px 22px; border-bottom: 1px solid var(--mh-line);
  background: linear-gradient(#fffaf0, #f3ead8);
}
.mh-dialog-title { margin: 0; font-size: 20px; letter-spacing: 0.04em; }
.mh-dialog-sub { margin: 2px 0 0; font-size: 12px; color: var(--mh-muted); }
.mh-dialog-body { padding: 18px 22px; overflow: auto; flex: 1; }
.mh-dialog-foot {
  display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end;
  padding: 14px 22px; border-top: 1px solid var(--mh-line); background: #fbf5e9;
}
.mh-icon-btn {
  width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--mh-line);
  background: #fff; color: var(--mh-ink); font-size: 16px; cursor: pointer;
}
.mh-icon-btn:hover { background: #f0e6d3; }

.mh-btn {
  appearance: none; border: 1px solid var(--mh-line); background: #fff;
  color: var(--mh-ink); padding: 8px 16px; border-radius: 999px;
  font-size: 14px; cursor: pointer; font-family: inherit;
}
.mh-btn:hover { background: #f1e7d4; }
.mh-btn[disabled] { opacity: 0.5; cursor: default; }
.mh-btn-primary { background: var(--mh-blue); border-color: var(--mh-blue); color: #fdf8ec; }
.mh-btn-primary:hover { background: #253c74; }
.mh-btn-danger { color: var(--mh-red); border-color: #dcc0b8; }
.mh-btn-danger:hover { background: #f5e2dd; }

.mh-album-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.mh-album-row {
  display: grid; grid-template-columns: 64px 1fr auto; gap: 14px; align-items: center;
  padding: 8px; border: 1px solid var(--mh-line); border-radius: 12px; background: #fffdf7;
  cursor: pointer; text-align: left; width: 100%;
}
.mh-album-row:hover { border-color: var(--mh-blue); }
.mh-thumb { width: 64px; height: 64px; border-radius: 8px; object-fit: cover; display: block; background: #e9dfcc; }
.mh-album-row-title { font-size: 16px; }
.mh-album-row-meta { font-size: 12px; color: var(--mh-muted); margin-top: 4px; }
.mh-chevron { color: var(--mh-muted); font-size: 18px; }

.mh-empty {
  padding: 22px; text-align: center; color: var(--mh-muted);
  border: 1px dashed var(--mh-line); border-radius: 12px; background: #fffdf7;
}

.mh-field { display: grid; gap: 6px; margin-bottom: 14px; }
.mh-field label { font-size: 13px; color: var(--mh-muted); }
.mh-input, .mh-textarea {
  width: 100%; box-sizing: border-box; border: 1px solid var(--mh-line); border-radius: 10px;
  background: #fffdf7; color: var(--mh-ink); padding: 10px 12px; font: inherit; font-size: 14px;
}
.mh-textarea { min-height: 110px; resize: vertical; line-height: 1.6; }
.mh-input:focus, .mh-textarea:focus { outline: 2px solid rgba(47, 75, 143, 0.28); border-color: var(--mh-blue); }

.mh-media-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 10px;
  margin: 6px 0 12px;
}
.mh-media-tile { position: relative; border-radius: 10px; overflow: hidden; border: 1px solid var(--mh-line); background: #fff; }
.mh-media-tile img { width: 100%; height: 110px; object-fit: cover; display: block; }
.mh-media-tile audio { width: 100%; padding: 6px; box-sizing: border-box; }
.mh-media-tile .mh-tile-label { font-size: 12px; padding: 6px 8px; color: var(--mh-muted); }
.mh-tile-remove {
  position: absolute; top: 6px; right: 6px; width: 24px; height: 24px; border-radius: 50%;
  border: 0; background: rgba(24, 20, 14, 0.66); color: #fff; cursor: pointer; line-height: 1;
}
.mh-cover-badge {
  position: absolute; left: 6px; top: 6px; background: var(--mh-blue); color: #fdf8ec;
  font-size: 11px; padding: 2px 8px; border-radius: 999px;
}

.mh-viewer-cover { width: 100%; max-height: 240px; object-fit: cover; border-radius: 12px; display: block; }
.mh-viewer-title { margin: 14px 0 4px; font-size: 22px; }
.mh-viewer-meta { color: var(--mh-muted); font-size: 12px; margin: 0 0 14px; }
.mh-viewer-text { line-height: 1.75; white-space: pre-wrap; margin: 0 0 16px; }
.mh-viewer-media { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.mh-viewer-media img { width: 100%; height: 140px; object-fit: cover; border-radius: 10px; display: block; cursor: zoom-in; border: 1px solid var(--mh-line); }
.mh-viewer-media audio { width: 100%; }
.mh-audio-card { border: 1px solid var(--mh-line); border-radius: 10px; padding: 8px; background: #fffdf7; }

.mh-browse { font-family: "Noto Serif SC", "Songti SC", serif; }
.mh-browse-head { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 14px; }
.mh-browse-title { margin: 0; font-size: 20px; letter-spacing: 0.06em; }
.mh-browse-tools { display: flex; gap: 8px; flex-wrap: wrap; }
.mh-browse-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px; }
.mh-card {
  border: 1px solid #d9cdb6; border-radius: 14px; overflow: hidden; background: #fffdf7;
  cursor: pointer; text-align: left; padding: 0; font: inherit; color: #2c2a26;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}
.mh-card:hover { transform: translateY(-2px); box-shadow: 0 12px 24px rgba(40, 33, 22, 0.14); }
.mh-card img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; display: block; }
.mh-card-body { padding: 10px 12px 14px; }
.mh-card-title { font-size: 15px; margin: 0 0 4px; }
.mh-card-meta { font-size: 12px; color: #7a7365; }

.mh-status { margin: 0 0 12px; font-size: 13px; color: #2f4b8f; }
.mh-status[data-kind="error"] { color: #a8443a; }
.mh-status[data-kind="success"] { color: #3f6b47; }

.mh-toast {
  position: fixed; left: 50%; bottom: 32px; transform: translateX(-50%);
  background: rgba(30, 26, 20, 0.9); color: #fdf8ec; padding: 10px 18px;
  border-radius: 999px; font-size: 13px; z-index: 2147483000; pointer-events: none;
  font-family: "Noto Serif SC", serif; opacity: 0; transition: opacity 0.2s ease;
}
.mh-toast[data-show="true"] { opacity: 1; }

.mh-hint { font-size: 12px; color: #7a7365; margin: 6px 0 0; }
`;
