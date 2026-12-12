// 坐标取自正式 SVG 的同名地标；南大门 → 南一门由用户确认。
// 湖心亭、化成天下人文科学墙、学二食堂、银杏林暂未确认位置，不绑定。
const points = [
  ['einstein-square', '爱因斯坦广场', 1513.22, 933.08, new URL('./assets/stickers/爱因斯坦广场.png', import.meta.url).href],
  ['donghua-garden', '东华园', 775.51, 932.7, new URL('./assets/stickers/东华园.png', import.meta.url).href],
  ['east-nine', '东九教学楼', 1171.27, 955.53, new URL('./assets/stickers/东九教学楼.png', import.meta.url).href],
  ['huxi-river', '湖溪河', 1363.98, 1030.75, new URL('./assets/stickers/湖溪河.png', import.meta.url).href],
  ['jijin-garden', '集锦园', 702.51, 819.88, new URL('./assets/stickers/集锦园.png', import.meta.url).href],
  ['founding-monument', '建校纪念碑', 492.83, 957.43, new URL('./assets/stickers/建校纪念碑.png', import.meta.url).href],
  ['celebrities-garden', '世界文化名人园', 798.29, 1082.95, new URL('./assets/stickers/名人园.png', import.meta.url).href],
  ['south-main-gate', '南大门', 680.63, 1216.97, new URL('./assets/stickers/南大门.png', import.meta.url).href],
  ['youth-garden', '青年园', 476.32, 1003.84, new URL('./assets/stickers/青年园.png', import.meta.url).href],
  ['optoelectronics-center', '武汉光电国家研究中心', 1125.03, 1077.88, new URL('./assets/stickers/武汉光电国家研究中心.png', import.meta.url).href],
  ['west-twelve', '西十二教学楼', 422.35, 1161.78, new URL('./assets/stickers/西十二.png', import.meta.url).href],
  ['history-museum', '校史馆', 633.34, 1037.69, new URL('./assets/stickers/校史馆.jpg', import.meta.url).href],
  ['new-optoelectronics', '新光电信息大楼', 1447.09, 1245.02, new URL('./assets/stickers/新光电.jpg', import.meta.url).href],
  ['yujia-lake', '喻家湖', 1344.82, 490.73, new URL('./assets/stickers/喻家湖.png', import.meta.url).href],
  ['yujia-hill', '喻家山', 831.82, 649.5, new URL('./assets/stickers/喻家山.png', import.meta.url).href],
  ['yuyuan-canteen', '喻园餐厅', 698.59, 845.07, new URL('./assets/stickers/喻园餐厅.png', import.meta.url).href],
  ['yunyuan-canteen', '韵苑学生食堂', 1364.96, 917.53, new URL('./assets/stickers/韵苑学生食堂.png', import.meta.url).href],
  ['zuiwan-pavilion', '醉晚亭', 819.79, 1104.06, new URL('./assets/stickers/醉晚亭.jpg', import.meta.url).href],
];

export function createCampusLandmarks(width = 1720, height = 1499) {
  return points.map(([id, name, x, y, cover]) => ({
    id, name, cover, u: x / width, v: y / height,
    // 地标名及其附近的点选区；归一化后跟随地图缩放，不使用屏幕坐标。
    hitArea: [[x - 24, y - 18], [x + 24, y - 18], [x + 24, y + 18], [x - 24, y + 18]]
      .map(([px, py]) => [px / width, py / height]),
  }));
}
