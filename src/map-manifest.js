import { createCampusLandmarks } from './map-landmarks.js';

// 正式地图与地标插画封面；其余自由点仍可创建相册。
// 用 new URL 让 Vite 在开发与构建时都能正确解析并拷贝这张 8MB 的地图。
export const CAMPUS_MAP_URL = new URL(
  './assets/campus-map.svg',
  import.meta.url,
).href;

export const CAMPUS_MANIFEST = {
  mapId: 'hust-main-campus',
  mapVersion: 1,
  width: 1720,
  height: 1499,
  image: CAMPUS_MAP_URL,
  landmarks: createCampusLandmarks(),
};
