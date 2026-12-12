/**
 * createAlbumApp —— B 模块对外入口（CONTRACT 6.2）。
 *
 *   const app = await createAlbumApp({ map, manifest, browseContainer, modalContainer });
 *   app.destroy();
 *
 * 依赖 C 实现的 map 接口：
 *   map.surface / map.overlay / map.coordinateSize / map.on('tap', handler) / map.getScreenCTM?.
 */

import { AlbumStore, newId } from '../storage/db.js';
import { MarkerLayer, landmarkAt } from '../markers/marker-layer.js';
import { Modal } from './dialog.js';
import { ALBUM_CSS } from './styles.js';
import { buildCover, placeholderCoverDataUrl } from './cover.js';
import { compressImage, createAudioRecorder, isImage, isAudio } from './media.js';
import { locationBody, AlbumEditor, viewerBody, lightboxBody, conflictBody } from './views.js';
import { exportBackup, downloadBlob, readBackupFile, applyBackup } from '../backup/backup.js';
import { h, clear, fmtBytes, fmtDate, createUrlPool, showStatus } from './ui.js';

const STYLE_ID = 'mh-album-styles';

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = ALBUM_CSS;
  document.head.appendChild(style);
}

function stamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

/**
 * @param {{
 *   map: any,
 *   manifest: any,
 *   browseContainer: HTMLElement,
 *   modalContainer?: HTMLElement,
 *   config?: { assetBase?: string, mergeDistance?: number, maxEdge?: number, quality?: number },
 * }} options
 */
export async function createAlbumApp({ map, manifest, browseContainer, modalContainer, config = {} }) {
  if (!map?.overlay) throw new Error('createAlbumApp: map.overlay 缺失，请先确认 C 的地图已初始化');
  if (!browseContainer) throw new Error('createAlbumApp: 缺少 browseContainer');

  ensureStyles();

  const app = new AlbumApp({
    map,
    manifest: manifest ?? {},
    browseContainer,
    modalContainer,
    config,
  });
  await app.init();
  return app;
}

class AlbumApp {
  constructor({ map, manifest, browseContainer, modalContainer, config }) {
    this.map = map;
    this.manifest = manifest;
    this.browseContainer = browseContainer;
    this.modalContainer = modalContainer ?? null;
    this.config = { mergeDistance: 0.02, ...config };
    this.store = null;
    this.markerLayer = null;
    this.modal = null;
    this.locations = [];
    this.albums = [];
    this.mediaCache = new Map();
    this.browsePool = createUrlPool();
    this.dialogPool = null;
    this.recorder = null;
    this.listening = true;
    this.buffer = null;
    this.unTap = null;
    this.busy = false;
    this.editor = null;
    this.editorState = null;
    this.lastDialog = null;
  }

  async init() {
    this.store = await AlbumStore.open();
    this.modal = new Modal(this.modalContainer);
    this.markerLayer = new MarkerLayer({
      map: this.map,
      manifest: this.manifest,
      onTap: () => {},
    });

    const onTap = (event) => {
      if (this.busy) return;
      this.onTap(event).catch((error) => this.fail(error));
    };
    this.unTap = typeof this.map.on === 'function' ? this.map.on('tap', onTap) : null;
    if (!this.unTap) {
      this.map.surface?.addEventListener('click', onTap);
      this.unTap = () => this.map.surface?.removeEventListener('click', onTap);
    }

    this.mountBrowse();
    await this.reload();
  }

  /* ------------------------------ 数据 ------------------------------ */

  async reload() {
    this.locations = await this.store.getLocations();
    this.albums = await this.store.getAlbums();
    this.mediaCache = new Map((await this.store.getAllMedia()).map((item) => [item.id, item]));
    this.renderMarkers();
    this.renderBrowse();
  }

  locationTitle(location) {
    const landmark = this.landmarkOf(location);
    if (landmark?.name) return landmark.name;
    return `地图上的回忆 · ${Math.round(location.u * 100)},${Math.round(location.v * 100)}`;
  }

  landmarkOf(location) {
    if (!location) return null;
    return (this.manifest.landmarks ?? []).find((item) => item.id === location.landmarkId)
      ?? landmarkAt(this.manifest, location.u, location.v);
  }

  albumsAt(locationId) {
    return this.albums.filter((album) => album.locationId === locationId);
  }

  /* ------------------------------ 标记与浏览区 ------------------------------ */

  renderMarkers() {
    const items = this.locations.map((location) => ({
      ...location,
      title: this.locationTitle(location),
      markerVisible: location.markerVisible !== false,
    }));
    this.markerLayer.render(items);
  }

  mountBrowse() {
    this.browseRoot = h('section', { class: 'mh-browse' });
    this.browseContainer.replaceChildren(this.browseRoot);
    this.statusNode = h('p', { class: 'mh-status', role: 'status' });
    this.fileInput = h('input', {
      type: 'file',
      accept: '.zip,application/zip',
      style: 'display:none',
      onchange: (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) this.importFile(file).catch((error) => this.fail(error));
      },
    });
    const toolbar = h(
      'div',
      { class: 'mh-browse-tools' },
      h('button', { class: 'mh-btn', type: 'button', onclick: () => this.runExport() }, '导出备份'),
      h('button', { class: 'mh-btn', type: 'button', onclick: () => this.fileInput.click() }, '导入备份'),
      this.fileInput,
    );
    const head = h(
      'header',
      { class: 'mh-browse-head' },
      h('h2', { class: 'mh-browse-title' }, '我的拾光', (this.titleCount = h('span', { text: '' }))),
      toolbar,
    );
    this.browseRoot.append(head, this.statusNode);
    this.grid = h('div', { class: 'mh-browse-grid' });
    this.browseRoot.appendChild(this.grid);
  }

  renderBrowse() {
    this.browsePool.releaseAll();
    const grid = this.grid;
    if (!grid) return;
    clear(grid);
    const albums = this.albums
      .slice()
      .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));

    if (!albums.length) {
      if (this.titleCount) this.titleCount.textContent = '';
      grid.appendChild(
        h('div', {
          class: 'mh-empty',
          text: '还没有相册。展开地图后，点一个位置就能开始记录。',
        }),
      );
      return;
    }
    if (this.titleCount) this.titleCount.textContent = `${albums.length} 则`;

    for (const album of albums) {
      const cover = this.coverUrlFor(album, this.browsePool);
      const location = this.locations.find((item) => item.id === album.locationId);
      const text = album.content?.payload?.text ?? '';
      const card = h(
        'button',
        { class: 'mh-card', type: 'button', onclick: () => this.openAlbum(album) },
        h('img', { src: cover, alt: '' }),
        h(
          'div',
          { class: 'mh-card-body' },
          h('h3', { class: 'mh-card-title', text: album.title || '未命名相册' }),
          h('p', {
            class: 'mh-card-meta',
            text: `${location ? this.locationTitle(location) : '未知位置'} · ${album.mediaIds?.length ?? 0} 项 · ${fmtDate(album.updatedAt || album.createdAt)}`,
          }),
          text ? h('p', { class: 'mh-card-text', text }) : null,
        ),
      );
      grid.appendChild(card);
    }
  }

  coverUrlFor(album, pool) {
    const media = album.coverMediaId ? this.mediaCache.get(album.coverMediaId) : null;
    if (media?.blob) return pool.get(media.blob);
    const fallback = this.albumsAt(album.locationId)
      .flatMap((item) => (item.mediaIds ?? []).map((id) => this.mediaCache.get(id)))
      .find((item) => item?.kind === 'image');
    return fallback?.blob ? pool.get(fallback.blob) : placeholderCoverDataUrl(album.title || 'M');
  }

  /* ------------------------------ 点击流程 ------------------------------ */

  async onTap(event) {
    const { clientX, clientY } = event ?? {};
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;

    const marker = this.markerLayer.hitTest(clientX, clientY);
    if (marker) {
      const location = this.locations.find((item) => item.id === marker.id);
      if (location) return this.openLocation(location);
    }

    const point = this.markerLayer.clientToMap(clientX, clientY);
    if (!point) return;

    const landmark = landmarkAt(this.manifest, point.u, point.v);
    if (landmark) {
      const existing = this.locations.find((item) => this.landmarkOf(item)?.id === landmark.id);
      if (existing) return this.openLocation(existing);
    }

    const near = this.nearestLocation(point, landmark);
    if (near) return this.openLocation(near);

    await this.startCreate({ u: point.u, v: point.v, landmarkId: landmark?.id ?? null });
  }

  nearestLocation(point, landmark = null) {
    const threshold = this.config.mergeDistance ?? 0.02;
    let best = null;
    for (const location of this.locations) {
      if (landmark && this.landmarkOf(location)?.id !== landmark.id) continue;
      const distance = Math.hypot(location.u - point.u, location.v - point.v);
      if (distance <= threshold && (!best || distance < best.distance)) best = { location, distance };
    }
    return best?.location ?? null;
  }

  /* ------------------------------ 地点弹窗 ------------------------------ */

  openLocation(location) {
    const albums = this.albumsAt(location.id);
    const pool = createUrlPool();
    const body = locationBody({
      albums,
      coverFor: (album) => this.coverUrlFor(album, pool),
      onOpenAlbum: (album) => {
        pool.releaseAll();
        this.openAlbum(album);
      },
    });

    const footer = [
      h('button', {
        class: 'mh-btn mh-btn-danger',
        type: 'button',
        onclick: () => this.confirmDeleteMarker(location),
      }, '删除标记'),
      h('button', {
        class: 'mh-btn mh-btn-primary',
        type: 'button',
        onclick: () => {
          pool.releaseAll();
          this.openEditor({ mode: 'create', location, landmark: this.landmarkOf(location) });
        },
      }, '新建相册'),
    ];

    this.modal.show({
      title: this.locationTitle(location),
      subtitle: albums.length ? `${albums.length} 则记录` : '还没有记录',
      body,
      footer,
      onClose: () => pool.releaseAll(),
    });
  }

  /* ------------------------------ 编辑 ------------------------------ */

  async startCreate(draft) {
    return this.openEditor({ mode: 'create', draft, landmark: this.landmarkOf(draft) });
  }

  async openEditor({ mode, location, draft, album }) {
    if (this.editorState) return;
    this.busy = true;
    try {
      const pool = createUrlPool();
      let media = [];
      if (mode === 'edit' && album) {
        media = (await this.store.getMediaList(album.mediaIds ?? [])).filter(Boolean);
        if (album.coverMediaId && !media.some((item) => item.id === album.coverMediaId)) {
          const savedCover = await this.store.getMedia(album.coverMediaId);
          if (savedCover) media.push(savedCover);
        }
      }
      const spot = location ?? draft ?? this.locations.find((item) => item.id === album?.locationId);
      const landmark = this.landmarkOf(spot);
      const cover = await buildCover({ manifest: this.manifest, manifestBase: this.config.assetBase, location: spot, landmark });
      const defaultCover = cover ? { id: newId(), kind: 'cover', name: landmark ? `${landmark.name} · 默认封面` : '地图区域 · 默认封面',
        mime: cover.mime, blob: cover.blob, width: cover.width, height: cover.height } : null;
      const savedCoverId = album?.coverMediaId;
      const hasSavedCover = media.some((item) => item.id === savedCoverId);
      if (!hasSavedCover && defaultCover) media.push(defaultCover);
      const state = {
        mode,
        location: location ?? null,
        draft: draft ?? null,
        album: album ?? null,
        title: album?.title ?? landmark?.name ?? '',
        text: album?.content?.payload?.text ?? '',
        author: album?.content?.payload?.author ?? '',
        media,
        coverMediaId: hasSavedCover ? savedCoverId : defaultCover?.id ?? null,
        defaultCover,
        defaultCoverLabel: landmark ? `${landmark.name}的贴纸` : '标记附近的地图',
      };
      this.editorState = state;

      const editor = new AlbumEditor({
        state,
        callbacks: {
          onAddImages: () => this.pickImages().catch((error) => this.fail(error)),
          onChangeCover: () => this.pickCover().catch((error) => this.fail(error)),
          onResetCover: () => {
            if (!state.defaultCover) return;
            if (!state.media.some((item) => item.id === state.defaultCover.id)) state.media.push(state.defaultCover);
            state.coverMediaId = state.defaultCover.id;
            editor.refresh();
          },
          onAddAudio: () => this.pickAudio().catch((error) => this.fail(error)),
          onToggleRecord: () => this.toggleRecord(editor).catch((error) => this.fail(error)),
          onRemoveMedia: (id) => {
            state.media = state.media.filter((item) => item.id !== id);
            if (state.coverMediaId === id) {
              if (state.defaultCover && !state.media.some((item) => item.id === state.defaultCover.id)) state.media.push(state.defaultCover);
              state.coverMediaId = state.defaultCover?.id ?? null;
            }
            editor.refresh();
          },
          onSetCover: (id) => {
            state.coverMediaId = id;
            editor.refresh();
          },
          urlFor: (item) => pool.get(item.blob),
        },
      });
      this.editor = editor;
      this.recorder = createAudioRecorder();

      const footer = [
        h('button', { class: 'mh-btn', type: 'button', onclick: () => this.closeEditor() }, '取消'),
        h('button', {
          class: 'mh-btn mh-btn-primary',
          type: 'button',
          onclick: () => this.saveEditor().catch((error) => this.fail(error)),
        }, mode === 'edit' ? '保存修改' : '保存相册'),
      ];

      this.modal.show({
        title: mode === 'edit' ? '编辑相册' : '新建相册',
        subtitle: mode === 'edit' ? '保存后立即同步到标记和下方浏览区' : '保存后才会在浏览区出现',
        body: editor.root,
        footer,
        onClose: () => {
          this.recorder?.cancel();
          pool.releaseAll();
          this.editor = null;
          this.editorState = null;
          this.recorder = null;
          this.busy = false;
        },
      });
    } finally {
      this.busy = false;
    }
  }

  closeEditor() {
    this.modal.close();
  }

  async pickCover() {
    const state = this.editorState;
    const [file] = await pickFiles('image/*', false);
    if (!file || !isImage(file) || this.editorState !== state) return;
    const image = await compressImage(file, { maxEdge: 960, quality: 0.86 });
    if (this.editorState !== state) return;
    const item = { id: newId(), kind: 'cover', name: file.name || '相册封面',
      mime: image.mime, blob: image.blob, width: image.width, height: image.height };
    state.media.push(item);
    state.coverMediaId = item.id;
    this.editor.refresh();
  }

  async pickImages() {
    const files = await pickFiles('image/*', true);
    if (!files.length) return;
    for (const file of files) {
      if (!isImage(file)) continue;
      const compressed = await compressImage(file, {
        maxEdge: this.config.maxEdge,
        quality: this.config.quality,
      });
      this.editorState.media.push({
        id: newId(),
        kind: 'image',
        name: file.name || '图片',
        mime: compressed.mime,
        blob: compressed.blob,
        width: compressed.width,
        height: compressed.height,
      });
      this.editor.refresh();
    }
  }

  async pickAudio() {
    const files = await pickFiles('audio/*', false);
    if (!files.length) return;
    for (const file of files) {
      if (!isAudio(file)) continue;
      this.editorState.media.push({
        id: newId(),
        kind: 'audio',
        name: file.name || '音频',
        mime: file.type || 'audio/mpeg',
        blob: file,
        duration: null,
        width: null,
        height: null,
      });
      this.editor.refresh();
    }
  }

  async toggleRecord(editor) {
    if (!this.recorder) throw new Error('当前浏览器不支持录音，可以用「上传音频」');
    if (!this.recorder.active) {
      await this.recorder.start();
      editor.setRecording(true);
      return;
    }
    const result = await this.recorder.stop();
    editor.setRecording(false);
    if (!result || !result.blob.size) return;
    this.editorState.media.push({
      id: newId(),
      kind: 'audio',
      name: '录音',
      mime: result.mime,
      blob: result.blob,
      duration: result.duration,
      width: null,
      height: null,
    });
    this.editor.refresh();
  }

  async saveEditor() {
    const state = this.editorState;
    if (!state) return;
    const editor = this.editor;
    const fields = editor.read();
    const title = fields.title || '未命名相册';
    const now = Date.now();
    this.busy = true;
    try {
      let location = state.location;
      let media = state.media.filter((item) => item.kind !== 'cover' || item.id === state.coverMediaId);

      if (state.mode === 'create') {
        if (!location) {
          location = {
            id: newId(),
            mapId: this.manifest.mapId ?? 'campus',
            mapVersion: this.manifest.mapVersion ?? 1,
            landmarkId: state.draft.landmarkId ?? null,
            u: state.draft.u,
            v: state.draft.v,
            markerVisible: true,
          };
        }
        const landmark = this.landmarkOf(location);
        let coverMediaId = state.coverMediaId;
        if (!coverMediaId) {
          const cover = await buildCover({
            manifest: this.manifest,
            manifestBase: this.config.assetBase,
            location,
            landmark,
          });
          if (cover) {
            const coverId = newId();
            media.push({ id: coverId, kind: 'cover', name: '封面', mime: cover.mime, blob: cover.blob, width: cover.width, height: cover.height });
            coverMediaId = coverId;
          }
        }
        const album = {
          id: newId(),
          locationId: location.id,
          title,
          coverMediaId: coverMediaId ?? null,
          mediaIds: media.filter((item) => item.kind !== 'cover').map((item) => item.id),
          content: { schemaVersion: 1, payload: { text: fields.text, author: fields.author } },
          createdAt: now,
          updatedAt: now,
        };
        await this.store.putBundle({ location, album, media });
      } else {
        const album = { ...state.album };
        album.title = title;
        album.mediaIds = media.filter((item) => item.kind !== 'cover').map((item) => item.id);
        album.content = { schemaVersion: 1, payload: { text: fields.text, author: fields.author } };
        album.coverMediaId = state.coverMediaId ?? album.coverMediaId ?? null;
        album.updatedAt = now;
        // 只把本次新增的媒体落库，已有媒体不重复写
        const newMedia = media.filter((item) => item.kind === 'cover' || !this.mediaCache.has(item.id));
        await this.store.updateAlbum(album, newMedia);
      }

      await this.reload();
      this.modal.close();
      this.toast(state.mode === 'edit' ? '已保存修改' : '相册已保存');
    } finally {
      this.busy = false;
    }
  }

  /* ------------------------------ 查看 ------------------------------ */

  async openAlbum(album) {
    const media = (await this.store.getMediaList(album.mediaIds ?? [])).filter(Boolean);
    const pool = createUrlPool();
    const cover = this.coverUrlFor(album, pool);
    this.lastDialog = { album, media };

    const location = this.locations.find((item) => item.id === album.locationId);
    const place = location ? this.locationTitle(location) : album.content?.payload?.mapName ?? '';
    const stamp = new Date(album.updatedAt || album.createdAt || Date.now());
    const month = `${stamp.getFullYear()}.${String(stamp.getMonth() + 1).padStart(2, '0')}`;
    const chips = [place, `${media.length} 则`, month].filter(Boolean);

    const body = viewerBody({
      album,
      media,
      coverUrl: cover,
      locationTitle: place,
      chips,
      onOpenCover: media.some((item) => item.id === album.coverMediaId)
        ? () => this.openLightbox(media.find((item) => item.id === album.coverMediaId))
        : null,
      onOpenImage: {
        urlFor: (item) => pool.get(item.blob),
        onOpen: (item) => this.openLightbox(item),
      },
    });

    const footer = [
      h('button', { class: 'mh-btn', type: 'button', onclick: () => this.modal.close() }, '关闭'),
      h('button', {
        class: 'mh-btn mh-btn-danger',
        type: 'button',
        onclick: () => this.confirmDeleteAlbum(album),
      }, '删除相册'),
      h('button', {
        class: 'mh-btn mh-btn-primary',
        type: 'button',
        onclick: () => {
          pool.releaseAll();
          this.openEditor({ mode: 'edit', album });
        },
      }, '继续添加'),
    ];

    this.modal.show({
      title: album.title || '未命名相册',
      body,
      footer,
      onClose: () => pool.releaseAll(),
    });
  }

  openLightbox(item) {
    if (!item?.blob) return;
    // 查看器的 ObjectURL 池在切屏时会被释放，灯箱必须自己建一份
    const pool = createUrlPool();
    const url = pool.get(item.blob);
    this.modal.show({
      title: item.name || '图片',
      body: lightboxBody({ url, alt: item.name || '' }),
      footer: [h('button', { class: 'mh-btn', type: 'button', onclick: () => this.reopenViewer() }, '返回')],
      onClose: () => pool.releaseAll(),
    });
  }

  reopenViewer() {
    if (this.lastDialog) this.openAlbum(this.lastDialog.album);
  }

  /* ------------------------------ 删除 ------------------------------ */

  confirmDeleteAlbum(album) {
    this.modal.show({
      title: '删除相册',
      body: h('p', { text: `确定删除《${album.title || '未命名相册'}》吗？相册里的图片和音频会一起清理，无法撤销。` }),
      footer: [
        h('button', { class: 'mh-btn', type: 'button', onclick: () => this.modal.close() }, '取消'),
        h('button', {
          class: 'mh-btn mh-btn-danger',
          type: 'button',
          onclick: async () => {
            await this.store.deleteAlbum(album.id);
            await this.reload();
            this.modal.close();
            this.toast('相册已删除');
          },
        }, '删除'),
      ],
    });
  }

  confirmDeleteMarker(location) {
    const count = this.albumsAt(location.id).length;
    this.modal.show({
      title: '删除标记',
      body: h('p', {
        text: count
          ? `这个位置有 ${count} 本相册。可以只删标记（相册仍保留在浏览区），也可以连同相册一起删除。`
          : '确定删除这个标记吗？',
      }),
      footer: [
        h('button', { class: 'mh-btn', type: 'button', onclick: () => this.modal.close() }, '取消'),
        count
          ? h('button', {
              class: 'mh-btn',
              type: 'button',
              onclick: async () => {
                await this.store.deleteLocation(location.id, { deleteAlbums: false });
                await this.reload();
                this.modal.close();
                this.toast('标记已删除，相册仍在浏览区');
              },
            }, '只删标记')
          : null,
        h('button', {
          class: 'mh-btn mh-btn-danger',
          type: 'button',
          onclick: async () => {
            await this.store.deleteLocation(location.id, { deleteAlbums: true });
            await this.reload();
            this.modal.close();
            this.toast('标记和相册已删除');
          },
        }, count ? '标记和相册都删' : '删除'),
      ],
    });
  }

  /* ------------------------------ 备份 ------------------------------ */

  async runExport() {
    showStatus(this.browseRoot, '正在导出备份……');
    try {
      const { blob, manifest } = await exportBackup(this.store);
      downloadBlob(blob, `myhust-backup-${stamp()}.zip`);
      showStatus(
        this.browseRoot,
        `已导出 ${manifest.albums.length} 本相册、${manifest.media.length} 个媒体文件（${fmtBytes(blob.size)}）`,
        'success',
      );
    } catch (error) {
      showStatus(this.browseRoot, `导出失败：${error.message}`, 'error');
    }
  }

  async importFile(file) {
    showStatus(this.browseRoot, '正在读取备份……');
    const parsed = await readBackupFile(file);
    const existingAlbums = new Set(this.albums.map((item) => item.id));
    const existingLocations = new Set(this.locations.map((item) => item.id));
    const conflicts =
      parsed.manifest.albums.filter((item) => existingAlbums.has(item.id)).length +
      parsed.manifest.locations.filter((item) => existingLocations.has(item.id)).length;

    if (!conflicts) {
      await applyBackup(this.store, parsed, { strategy: 'overwrite' });
      await this.reload();
      showStatus(this.browseRoot, `已导入 ${parsed.manifest.albums.length} 本相册`, 'success');
      return;
    }

    this.modal.show({
      title: '导入备份',
      subtitle: `备份包含 ${parsed.manifest.albums.length} 本相册`,
      body: conflictBody(conflicts),
      footer: [
        h('button', { class: 'mh-btn', type: 'button', onclick: () => this.modal.close() }, '取消'),
        h('button', {
          class: 'mh-btn',
          type: 'button',
          onclick: () => this.applyImport(parsed, 'skip'),
        }, '跳过冲突'),
        h('button', {
          class: 'mh-btn',
          type: 'button',
          onclick: () => this.applyImport(parsed, 'copy'),
        }, '保留两份'),
        h('button', {
          class: 'mh-btn mh-btn-danger',
          type: 'button',
          onclick: () => this.applyImport(parsed, 'overwrite'),
        }, '覆盖'),
      ],
    });
  }

  async applyImport(parsed, strategy) {
    await applyBackup(this.store, parsed, { strategy });
    await this.reload();
    this.modal.close();
    showStatus(this.browseRoot, `导入完成（${strategy === 'skip' ? '跳过冲突' : strategy === 'copy' ? '保留两份' : '覆盖'}）`, 'success');
    this.toast('备份已导入');
  }

  /* ------------------------------ 杂项 ------------------------------ */

  toast(message) {
    let node = document.querySelector('.mh-toast');
    if (!node) {
      node = h('div', { class: 'mh-toast', role: 'status' });
      document.body.appendChild(node);
    }
    node.textContent = message;
    node.dataset.show = 'true';
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      node.dataset.show = 'false';
    }, 2400);
  }

  fail(error) {
    console.error('[album]', error);
    showStatus(this.browseRoot, `操作失败：${error.message}`, 'error');
  }

  destroy() {
    this.unTap?.();
    this.recorder?.cancel();
    this.markerLayer?.destroy();
    this.modal?.destroy();
    this.browsePool.releaseAll();
    this.store?.close();
    document.querySelector('.mh-toast')?.remove();
  }
}

function pickFiles(accept, multiple) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = Boolean(multiple);
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []);
      input.remove();
      resolve(files);
    });
    input.addEventListener('cancel', () => {
      input.remove();
      resolve([]);
    });
    input.click();
  });
}
