/** 弹窗内的几种界面：地点相册列表、相册编辑、相册查看、图片放大。 */

import { h, fmtDate, fmtDuration } from './ui.js';

/** 相册列表行（地点弹窗里用）。 */
export function albumRow({ album, coverUrl, onOpen }) {
  const count = album.mediaIds?.length ?? 0;
  return h(
    'button',
    { class: 'mh-album-row', type: 'button', onclick: () => onOpen(album) },
    h('img', { class: 'mh-thumb', src: coverUrl, alt: '' }),
    h(
      'div',
      {},
      h('div', { class: 'mh-album-row-title', text: album.title || '未命名相册' }),
      h('div', {
        class: 'mh-album-row-meta',
        text: `${count} 项内容 · ${fmtDate(album.updatedAt || album.createdAt)}`,
      }),
    ),
    h('span', { class: 'mh-chevron', text: '›' }),
  );
}

/** 地点弹窗主体：已有相册列表 + 空状态。 */
export function locationBody({ albums, coverFor, onOpenAlbum }) {
  if (!albums.length) {
    return h('div', {
      class: 'mh-empty',
      text: '这个位置还没有相册。点击「新建相册」记录第一段回忆。',
    });
  }
  return h(
    'ul',
    { class: 'mh-album-list' },
    ...albums
      .slice()
      .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))
      .map((album) => h('li', {}, albumRow({ album, coverUrl: coverFor(album), onOpen: onOpenAlbum }))),
  );
}

/** 相册编辑界面；字段受控，媒体列表可刷新。 */
export class AlbumEditor {
  /**
   * @param {{
   *   state: {title: string, text: string, author: string, media: any[], coverMediaId: string|null},
   *   callbacks: {
   *     onAddImages: () => void,
     *     onChangeCover: () => void,
     *     onResetCover: () => void,
   *     onAddAudio: () => void,
   *     onToggleRecord: () => void,
   *     onRemoveMedia: (id: string) => void,
   *     onSetCover: (id: string) => void,
   *     urlFor: (media: any) => string,
   *   },
   * }} options
   */
  constructor({ state, callbacks }) {
    this.state = state;
    this.callbacks = callbacks;

    this.authorInput = h('input', {
      class: 'mh-input',
      type: 'text',
      maxlength: '24',
      placeholder: '署名（可以不填）',
      value: state.author ?? '',
      oninput: () => {
        state.author = this.authorInput.value;
      },
    });
    this.titleInput = h('input', {
      class: 'mh-input',
      type: 'text',
      maxlength: '60',
      placeholder: '给这段回忆起个名字',
      value: state.title,
      oninput: () => {
        state.title = this.titleInput.value;
      },
    });
    this.textArea = h('textarea', {
      class: 'mh-textarea',
      placeholder: '写点什么……（可留空）',
      oninput: () => {
        state.text = this.textArea.value;
      },
    });
    this.textArea.value = state.text ?? '';

    this.coverPreview = h('div', { class: 'mh-editor-cover' });
    this.mediaGrid = h('div', { class: 'mh-media-grid' });
    this.recordBtn = h(
      'button',
      { class: 'mh-btn', type: 'button', onclick: () => callbacks.onToggleRecord() },
      '● 录音',
    );

    this.root = h(
      'div',
      {},
      h('div', { class: 'mh-field' }, h('label', { text: '标题' }), this.titleInput),
      h('div', { class: 'mh-field' }, h('label', { text: '相册封面' }), this.coverPreview),
      h('div', { class: 'mh-field' }, h('label', { text: '署名' }), this.authorInput),
      h(
        'div',
        { class: 'mh-field' },
        h('label', { text: '正文 / 记忆' }),
        this.textArea,
      ),
      this.mediaGrid,
      h(
        'div',
        { class: 'mh-browse-tools' },
        h('button', { class: 'mh-btn', type: 'button', onclick: () => callbacks.onAddImages() }, '＋ 添加图片'),
        this.recordBtn,
        h('button', { class: 'mh-btn', type: 'button', onclick: () => callbacks.onAddAudio() }, '＋ 上传音频'),
      ),
      h('p', {
        class: 'mh-hint',
        text: '封面可以单独更换，也可以把下方的内容图片设为封面。',
      }),
    );

    this.refresh();
  }

  setRecording(active) {
    this.recordBtn.textContent = active ? '■ 停止录音' : '● 录音';
    this.recordBtn.classList.toggle('mh-btn-danger', active);
  }

  refresh() {
    const cover = this.state.media.find((item) => item.id === this.state.coverMediaId);
    this.coverPreview.replaceChildren();
    const preview = cover
      ? h('img', { class: 'mh-editor-cover-image', src: this.callbacks.urlFor(cover), alt: '当前相册封面' })
      : h('div', { class: 'mh-editor-cover-empty', text: '尚无封面' });
    const isDefault = Boolean(cover && cover.id === this.state.defaultCover?.id);
    this.coverPreview.append(preview, h('div', { class: 'mh-editor-cover-controls' },
      h('p', { class: 'mh-hint', text: !cover ? '可以选择一张图片作为封面。' : isDefault ? `默认使用${this.state.defaultCoverLabel}，可以随时更换。` : '当前使用你选择的封面。' }),
      h('div', { class: 'mh-browse-tools' },
        h('button', { class: 'mh-btn', type: 'button', onclick: () => this.callbacks.onChangeCover() }, '更换封面'),
        this.state.defaultCover && !isDefault
          ? h('button', { class: 'mh-btn', type: 'button', onclick: () => this.callbacks.onResetCover() }, '恢复默认封面') : null,
      ),
    ));
    const grid = this.mediaGrid;
    grid.replaceChildren();
    const contentMedia = this.state.media.filter((item) => item.kind !== 'cover');
    if (!contentMedia.length) {
      grid.appendChild(h('p', { class: 'mh-hint', text: '还没有图片或音频。' }));
      return;
    }
    for (const media of contentMedia) {
      const isCover = this.state.coverMediaId === media.id;
      const tile = h('div', { class: 'mh-media-tile' });
      if (media.kind === 'audio') {
        tile.append(
          h('audio', { controls: '', preload: 'none', src: this.callbacks.urlFor(media) }),
          h('div', { class: 'mh-tile-label', text: media.name || '音频' }),
        );
      } else {
        tile.append(
          h('img', { src: this.callbacks.urlFor(media), alt: media.name || '' }),
          h('button', {
            class: 'mh-tile-remove',
            type: 'button',
            title: '移除',
            'aria-label': '移除',
            onclick: () => this.callbacks.onRemoveMedia(media.id),
          }, '×'),
        );
        if (isCover) tile.appendChild(h('span', { class: 'mh-cover-badge', text: '封面' }));
        else {
          tile.appendChild(
            h('button', {
              class: 'mh-btn',
              type: 'button',
              style: 'margin:6px;padding:4px 10px;font-size:12px;',
              onclick: () => this.callbacks.onSetCover(media.id),
            }, '设为封面'),
          );
        }
      }
      if (media.kind === 'audio') {
        tile.appendChild(
          h('button', {
            class: 'mh-tile-remove',
            type: 'button',
            title: '移除',
            'aria-label': '移除',
            onclick: () => this.callbacks.onRemoveMedia(media.id),
          }, '×'),
        );
      }
      grid.appendChild(tile);
    }
  }

  read() {
    return {
      title: this.titleInput.value.trim(),
      author: this.authorInput.value.trim(),
      text: this.textArea.value,
    };
  }
}

/** 查看相册。 */
export function viewerBody({ album, media, coverUrl, locationTitle, chips = [], onOpenImage, onOpenCover }) {
  const images = media.filter((item) => item.kind === 'image');
  const audios = media.filter((item) => item.kind === 'audio');
  const text = album.content?.payload?.text ?? '';
  const author = album.content?.payload?.author ?? '';
  const date = fmtDate(album.updatedAt || album.createdAt);

  return h(
    'div',
    {},
    h('p', { class: 'mh-eyebrow', text: `拾光 · ${locationTitle || '地图'}` }),
    chips.length
      ? h('div', { class: 'mh-chips' }, ...chips.map((label) => h('span', { class: 'mh-chip', text: label })))
      : null,
    h('img', {
      class: 'mh-viewer-cover' + (onOpenCover ? ' mh-zoomable' : ''),
      src: coverUrl,
      alt: '',
      onclick: onOpenCover ?? null,
    }),
    text
      ? h(
          'div',
          { class: 'mh-entry' },
          h('p', { class: 'mh-entry-head', text: `${author ? '@' + author + ' · ' : ''}${date}` }),
          h('p', { class: 'mh-viewer-text', text }),
        )
      : h('p', { class: 'mh-viewer-meta', text: date }),
    images.length
      ? h(
          'div',
          { class: 'mh-viewer-media' },
          ...images.map((item) =>
            h('img', {
              src: onOpenImage.urlFor(item),
              alt: item.name || '',
              loading: 'lazy',
              onclick: () => onOpenImage.onOpen(item),
            }),
          ),
        )
      : null,
    audios.length
      ? h(
          'div',
          { class: 'mh-viewer-media' },
          ...audios.map((item) =>
            h(
              'div',
              { class: 'mh-audio-card' },
              h('audio', { controls: '', preload: 'none', src: onOpenImage.urlFor(item) }),
              h('div', {
                class: 'mh-card-meta',
                text: `${item.name || '音频'}${item.duration ? ' · ' + fmtDuration(item.duration) : ''}`,
              }),
            ),
          ),
        )
      : null,
    !text && !images.length && !audios.length
      ? h('div', { class: 'mh-empty', text: '这本相册还是空的。' })
      : null,
  );
}

/** 图片放大。 */
export function lightboxBody({ url, alt }) {
  return h(
    'div',
    { style: 'display:grid;place-items:center;' },
    h('img', {
      class: 'mh-lightbox-img',
      src: url,
      alt,
      style: 'max-width:100%;max-height:70vh;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.25);',
    }),
  );
}

/** 导入冲突说明。 */
export function conflictBody(count) {
  return h(
    'div',
    {},
    h('p', { text: `备份里有 ${count} 条记录和现有数据 ID 相同，需要你决定怎么处理。` }),
    h('p', {
      class: 'mh-hint',
      text: '覆盖：用备份里的版本替换现有记录；跳过：保留现有记录，只导入不冲突的部分；保留两份：冲突记录换新 ID 一起导入。',
    }),
  );
}
