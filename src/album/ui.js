/** 轻量 DOM 工具与格式化。 */

/**
 * @param {string} tag
 * @param {Record<string, any>} [props] class/text/attrs/events（onclick 等）
 * @param {...(Node|string|null|undefined|Array<any>)} children
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = String(value);
    else if (key === 'value') el.value = value;
    else if (key === 'checked') el.checked = Boolean(value);
    else if (key === 'disabled') el.disabled = Boolean(value);
    else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'dataset') {
      Object.assign(el.dataset, value);
    } else {
      el.setAttribute(key, String(value));
    }
  }
  for (const child of children.flat(3)) {
    if (child == null || child === false) continue;
    el.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export function fmtDate(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  if (sameDay) return `今天 ${time}`;
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()} ${time}`;
}

export function fmtBytes(bytes) {
  if (!Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function fmtDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** 把 Blob 转成 ObjectURL，并在销毁时统一回收。 */
export function createUrlPool() {
  const urls = new Set();
  return {
    get(blob) {
      if (!blob) return '';
      const url = URL.createObjectURL(blob);
      urls.add(url);
      return url;
    },
    release(url) {
      if (url && urls.delete(url)) URL.revokeObjectURL(url);
    },
    releaseAll() {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    },
  };
}

export function textOf(element) {
  return (element?.value ?? element?.textContent ?? '').trim();
}

export function showStatus(container, message, kind = 'info') {
  if (!container) return;
  let node = container.querySelector('.mh-status');
  if (!node) {
    node = h('p', { class: 'mh-status', role: 'status' });
    container.prepend(node);
  }
  node.textContent = message;
  node.dataset.kind = kind;
  if (!message) node.remove();
}
