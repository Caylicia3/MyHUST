import { AlbumStore } from '../storage/db.js';

const PREFIX = 'myhust-demo-v1-';
const RECEIPT = 'myhust:demo-albums:v1';

export const DEMO_ALBUMS = [
  { id: 'ginkgo', x: 676, y: 890, date: '2026-11-22T15:30:00+08:00', image: 'ginkgo.jpg',
    title: '银杏黄了，又是一年', author: '小满',
    text: '下课后没有急着回宿舍，沿着树荫慢慢走。风一吹，金黄的叶子落了一路。\n\n约好明年还在这里拍一张，看看我们会有什么不一样。' },
  { id: 'pavilion', x: 819.79, y: 1104.06, date: '2026-06-18T18:20:00+08:00', image: 'pavilion.jpg',
    title: '把夏天留在醉晚亭', author: '阿禾', audio: true,
    text: '晚饭后绕远一点，去亭子边坐一会儿。没有赶作业，也没有看时间，只是聊起这一学期的小事。\n\n给这页夏天配了一首轻快的歌。等到很久以后，再听见它，应该还会想起今天。' },
  { id: 'lake', x: 1344.82, y: 490.73, date: '2025-10-12T16:40:00+08:00', image: 'lake.jpg',
    title: '喻家湖边的慢半拍', author: '一舟',
    text: '计划表里没有这段散步。原本只是想出来透口气，结果沿着湖边走了很久。\n\n水面收住了天光，树影晃了又晃。原来校园里，也藏着可以慢下来的地方。' },
  { id: 'classroom', x: 422.35, y: 1161.78, date: '2025-04-09T20:10:00+08:00', image: 'classroom.jpg',
    title: '西十二，最后一排靠窗', author: '阿泽',
    text: '一起占过座，也一起赶过截止时间。走廊里的脚步声渐渐少了，我们终于把最后一道题讲明白。\n\n那些看起来差不多的日子，后来都成了很舍不得的回忆。' },
  { id: 'history', x: 633.34, y: 1037.69, date: '2024-09-06T10:00:00+08:00', image: 'history.jpg',
    title: '第一次认真认识华科', author: '小满',
    text: '刚入学的时候，连校园里的路都还认不全。和新朋友一起走进校史馆，才慢慢知道这些建筑与名字背后的故事。\n\n那天在门口约定：接下来的日子，也要留下属于我们的故事。' },
  { id: 'lab', x: 1125.03, y: 1077.88, date: '2024-05-25T19:15:00+08:00', image: 'lab.jpg',
    title: '实验结束，天还没有黑', author: '林同学',
    text: '反复调了几次参数，终于得到想要的结果。收好电脑走出楼门，发现天边还留着一点亮色。\n\n把今天存进地图：有一点疲惫，也有一点终于做成了的开心。' },
];

/** 一次性追加展示内容；整组原子写入，不清空、不覆盖已有相册。 */
export async function seedDemoAlbums({
  manifest, base = import.meta.env?.BASE_URL ?? './',
  openStore = () => AlbumStore.open(),
  load = async (path) => {
    const response = await fetch(`${base}${path}`);
    if (!response.ok) throw new Error(`示例素材载入失败：${response.status}`);
    return response.blob();
  },
  storage = globalThis.localStorage,
} = {}) {
  const run = async () => {
    try { if (storage?.getItem(RECEIPT) === 'done') return 0; } catch { /* 隐私模式 */ }
    const store = await openStore();
    const remember = () => { try { storage?.setItem(RECEIPT, 'done'); } catch { /* 不影响保存 */ } };
    try {
      const existing = await store.getAlbums();
      // 已经存在示例时不补回被用户删掉的条目，也不还原用户的编辑。
      if (existing.some((album) => album.id.startsWith(PREFIX))) { remember(); return 0; }
      const payload = { locations: [], albums: [], media: [] };
      for (const sample of DEMO_ALBUMS) {
        const id = PREFIX + sample.id;
        const image = await load(`demo-albums/${sample.image}`);
        const mediaIds = [id + '-image'];
        payload.media.push({ id: mediaIds[0], kind: 'image', name: `${sample.title} · 校园插画`, mime: image.type || 'image/jpeg', blob: image });
        if (sample.audio) {
          const audio = await load('audio/be-happy.mp3');
          const audioId = id + '-audio';
          mediaIds.push(audioId);
          payload.media.push({ id: audioId, kind: 'audio', name: '示例配乐 · Be Happy — Michael Ramir C.（非现场录音）', mime: audio.type || 'audio/mpeg', blob: audio, duration: 91.298 });
        }
        payload.locations.push({ id: id + '-location', mapId: manifest.mapId, mapVersion: manifest.mapVersion,
          landmarkId: null, u: sample.x / manifest.width, v: sample.y / manifest.height, markerVisible: true });
        const timestamp = Date.parse(sample.date);
        payload.albums.push({ id, locationId: id + '-location', title: sample.title + '（示例）',
          coverMediaId: mediaIds[0], mediaIds,
          content: { schemaVersion: 1, payload: { author: sample.author,
            text: sample.text + '\n\n—— 展示样例：图片为校园插画，人物与故事均为虚构。' } },
          createdAt: timestamp, updatedAt: timestamp });
      }
      await store.importAll(payload);
      remember();
      return payload.albums.length;
    } finally { store.close(); }
  };
  // 多标签页同时首次打开时，只初始化一组。
  return globalThis.navigator?.locks
    ? navigator.locks.request(RECEIPT, run)
    : run();
}
