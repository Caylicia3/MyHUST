/**
 * IndexedDB 存储层（只有 B 写库，见 CONTRACT 5.1 / 7.4）。
 *
 * 三张表：
 *   locations  keyPath id
 *   albums     keyPath id，索引 byLocation -> locationId
 *   media      keyPath id（Blob 存在这里，不存 URL/路径）
 *
 * 所有写操作走事务；一个相册的保存 = location + album + 新 media 同一事务提交。
 */

export const DB_NAME = 'myhust';
export const DB_VERSION = 1;

export const STORES = /** @type {const} */ ({
  locations: 'locations',
  albums: 'albums',
  media: 'media',
});

/** @returns {Promise<IDBDatabase>} */
export function openDatabase() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.locations)) {
        db.createObjectStore(STORES.locations, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.albums)) {
        const albums = db.createObjectStore(STORES.albums, { keyPath: 'id' });
        albums.createIndex('byLocation', 'locationId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.media)) {
        db.createObjectStore(STORES.media, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('打开数据库失败'));
    req.onblocked = () => reject(new Error('数据库被其他标签页占用，请关闭后重试'));
  });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('事务被中止'));
    tx.onerror = () => reject(tx.error ?? new Error('事务失败'));
  });
}

function ask(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export class AlbumStore {
  /** @param {IDBDatabase} db */
  constructor(db) {
    this.db = db;
  }

  static async open() {
    return new AlbumStore(await openDatabase());
  }

  close() {
    this.db.close();
  }

  async getLocations() {
    const tx = this.db.transaction(STORES.locations, 'readonly');
    return ask(tx.objectStore(STORES.locations).getAll());
  }

  async getLocation(id) {
    const tx = this.db.transaction(STORES.locations, 'readonly');
    return ask(tx.objectStore(STORES.locations).get(id));
  }

  async getAlbums() {
    const tx = this.db.transaction(STORES.albums, 'readonly');
    return ask(tx.objectStore(STORES.albums).getAll());
  }

  async getAlbumsAt(locationId) {
    const tx = this.db.transaction(STORES.albums, 'readonly');
    const index = tx.objectStore(STORES.albums).index('byLocation');
    return ask(index.getAll(locationId));
  }

  async getAlbum(id) {
    const tx = this.db.transaction(STORES.albums, 'readonly');
    return ask(tx.objectStore(STORES.albums).get(id));
  }

  async getMedia(id) {
    const tx = this.db.transaction(STORES.media, 'readonly');
    return ask(tx.objectStore(STORES.media).get(id));
  }

  async getMediaList(ids) {
    if (!ids.length) return [];
    const tx = this.db.transaction(STORES.media, 'readonly');
    const store = tx.objectStore(STORES.media);
    const out = [];
    for (const id of ids) {
      const item = await ask(store.get(id));
      if (item) out.push(item);
    }
    return out;
  }

  async getAllMedia() {
    const tx = this.db.transaction(STORES.media, 'readonly');
    return ask(tx.objectStore(STORES.media).getAll());
  }

  /**
   * 保存一个地点及其相册与新媒体（同一事务，失败就都不写）。
   * @param {{location: object, album: object, media?: object[], deleteLocationIds?: string[]}} bundle
   */
  async putBundle({ location, album, media = [], deleteLocationIds = [] }) {
    const tx = this.db.transaction(
      [STORES.locations, STORES.albums, STORES.media],
      'readwrite',
    );
    const donePromise = done(tx);
    const locStore = tx.objectStore(STORES.locations);
    const albumStore = tx.objectStore(STORES.albums);
    const mediaStore = tx.objectStore(STORES.media);

    for (const id of deleteLocationIds) locStore.delete(id);
    locStore.put(location);
    albumStore.put(album);
    for (const item of media) mediaStore.put(item);

    await donePromise;
    return { location, album, media };
  }

  /** 只更新相册本身（改标题/正文/媒体引用），新 media 一起提交。 */
  async updateAlbum(album, media = []) {
    const tx = this.db.transaction([STORES.albums, STORES.media], 'readwrite');
    const donePromise = done(tx);
    tx.objectStore(STORES.albums).put(album);
    const mediaStore = tx.objectStore(STORES.media);
    for (const item of media) mediaStore.put(item);
    await donePromise;
    return album;
  }

  /**
   * 删除相册，并清理不再被任何相册引用的媒体。
   * 不级联删除地点（地点上是否还留着标记由调用方决定）。
   */
  async deleteAlbum(albumId) {
    const album = await this.getAlbum(albumId);
    if (!album) return { album: null, removedMedia: [] };

    const tx = this.db.transaction(STORES.albums, 'readwrite');
    const donePromise = done(tx);
    tx.objectStore(STORES.albums).delete(albumId);
    await donePromise;

    const removedMedia = await this.gcMedia();
    return { album, removedMedia };
  }

  /** 删除地点；deleteAlbums=true 时连同该地点所有相册一起删。 */
  async deleteLocation(locationId, { deleteAlbums = false } = {}) {
    const albums = await this.getAlbumsAt(locationId);
    if (deleteAlbums) {
      for (const album of albums) await this.deleteAlbum(album.id);
    }
    const tx = this.db.transaction(STORES.locations, 'readwrite');
    const donePromise = done(tx);
    tx.objectStore(STORES.locations).delete(locationId);
    await donePromise;
    return { removedAlbums: deleteAlbums ? albums.length : 0 };
  }

  /** 清理孤儿媒体：只被已删除相册引用过的图片/音频/封面。 */
  async gcMedia() {
    const albums = await this.getAlbums();
    const referenced = new Set();
    for (const album of albums) {
      for (const id of album.mediaIds ?? []) referenced.add(id);
      if (album.coverMediaId) referenced.add(album.coverMediaId);
    }
    const all = await this.getAllMedia();
    const orphans = all.filter((item) => !referenced.has(item.id));
    if (!orphans.length) return [];
    const tx = this.db.transaction(STORES.media, 'readwrite');
    const donePromise = done(tx);
    const store = tx.objectStore(STORES.media);
    for (const item of orphans) store.delete(item.id);
    await donePromise;
    return orphans;
  }

  /**
   * 备份导入：在一个事务里写入（调用方须先完成全部校验）。
   * @param {{locations: object[], albums: object[], media: object[]}} payload
   */
  async importAll({ locations, albums, media }) {
    const tx = this.db.transaction(
      [STORES.locations, STORES.albums, STORES.media],
      'readwrite',
    );
    const donePromise = done(tx);
    for (const item of locations) tx.objectStore(STORES.locations).put(item);
    for (const item of albums) tx.objectStore(STORES.albums).put(item);
    for (const item of media) tx.objectStore(STORES.media).put(item);
    await donePromise;
    return { locations: locations.length, albums: albums.length, media: media.length };
  }
}
