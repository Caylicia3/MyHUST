// C 已交付主校区 SVG；建筑级地标 ID 与 hitArea 后续补充。
// 即使 landmarks 为空，B 仍可在任意坐标建地点、创建相册并保存到 IndexedDB。
// 用 new URL 让 Vite 在开发与构建时都能正确解析并拷贝这张 8MB 的地图。
export const CAMPUS_MAP_URL = new URL(
  '../map/华中科技大学主校区漫画地图.svg',
  import.meta.url,
).href;

export const CAMPUS_MANIFEST = {
  mapId: 'hust-main-campus',
  mapVersion: 1,
  width: 1720,
  height: 1499,
  image: CAMPUS_MAP_URL,
  landmarks: [],
};
