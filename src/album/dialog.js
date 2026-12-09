/** 弹窗外壳：用原生 <dialog>，处于顶层，不会被地图容器裁切。 */

import { h } from './ui.js';

export class Modal {
  /** @param {HTMLElement} [container] */
  constructor(container) {
    this.container = container && container.isConnected ? container : document.body;
    this.el = h('dialog', { class: 'mh-dialog' });
    this.container.appendChild(this.el);
    this.onClose = null;
    this.el.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.close();
    });
    this.el.addEventListener('close', () => {
      // close 事件是异步派发的：期间又被 show 打开时不能清空新内容
      if (this.el.open) return;
      const callback = this.onClose;
      this.onClose = null;
      this.el.replaceChildren();
      callback?.();
    });
  }

  get isOpen() {
    return this.el.open;
  }

  /**
   * @param {{ title: string, subtitle?: string, body: Node, footer?: Node[], onClose?: () => void }} options
   */
  show({ title, subtitle, body, footer = [], onClose = null }) {
    // 同一个 dialog 换内容时，先把上一屏的清理回调跑掉（释放 ObjectURL、停录音等）
    const previous = this.onClose;
    this.onClose = null;
    previous?.();

    this.el.replaceChildren();
    const head = h(
      'header',
      { class: 'mh-dialog-head' },
      h(
        'div',
        {},
        h('h2', { class: 'mh-dialog-title', text: title }),
        subtitle ? h('p', { class: 'mh-dialog-sub', text: subtitle }) : null,
      ),
      h(
        'button',
        {
          class: 'mh-icon-btn',
          type: 'button',
          'aria-label': '关闭',
          title: '关闭',
          onclick: () => this.close(),
        },
        '×',
      ),
    );
    const bodyEl = h('div', { class: 'mh-dialog-body' }, body);
    const footEl = footer.length ? h('footer', { class: 'mh-dialog-foot' }, ...footer) : null;
    this.el.append(head, bodyEl, ...(footEl ? [footEl] : []));
    this.onClose = onClose;
    if (!this.el.open) this.el.showModal();
  }

  close() {
    if (this.el.open) this.el.close();
  }

  destroy() {
    this.onClose = null;
    this.el.remove();
  }
}
