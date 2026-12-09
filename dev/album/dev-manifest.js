/** 开发用 manifest：一张示意图 + 四个地标，全部内联，离线可跑。 */

export const MAP_WIDTH = 1400;
export const MAP_HEIGHT = 900;

const mapSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${MAP_WIDTH}" height="${MAP_HEIGHT}" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}">
  <rect width="${MAP_WIDTH}" height="${MAP_HEIGHT}" fill="#f6efe0"/>
  <g fill="#ece2cc">
    <rect x="0" y="470" width="${MAP_WIDTH}" height="42"/>
    <rect x="0" y="812" width="${MAP_WIDTH}" height="36"/>
    <rect x="560" y="0" width="40" height="${MAP_HEIGHT}"/>
    <rect x="1130" y="0" width="34" height="${MAP_HEIGHT}"/>
    <rect x="220" y="0" width="26" height="${MAP_HEIGHT}" opacity="0.55"/>
  </g>
  <g fill="#dbe3cd" stroke="#c2cea9" stroke-width="1.5">
    <rect x="300" y="180" width="400" height="250" rx="6"/>
    <rect x="640" y="520" width="330" height="230" rx="6"/>
    <rect x="90" y="640" width="280" height="150" rx="6"/>
  </g>
  <g fill="#d2dedf" stroke="#b3c5c8" stroke-width="1.5">
    <ellipse cx="1050" cy="650" rx="210" ry="115"/>
  </g>
  <g fill="#e6ead8" stroke="#cbd4b8" stroke-width="1.5" opacity="0.9">
    <rect x="760" y="120" width="180" height="140" rx="6"/>
    <rect x="420" y="720" width="150" height="70" rx="6"/>
  </g>
  <g font-family="serif" font-size="22" fill="#93826a" text-anchor="middle" letter-spacing="3">
    <text x="500" y="318">图书馆</text>
    <text x="805" y="648">梧桐语林</text>
    <text x="230" y="726">青年园</text>
    <text x="1050" y="660" font-size="20">眼镜湖</text>
    <text x="700" y="430" font-size="22" fill="#8a7a60" letter-spacing="5">华中科技大学 · 示意</text>
  </g>
</svg>`;

function svgData(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function coverData(title, color) {
  return svgData(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><rect width="320" height="320" fill="${color}"/><text x="160" y="176" font-family="serif" font-size="34" fill="#fdf8ec" text-anchor="middle" letter-spacing="4">${title}</text></svg>`,
  );
}

export function createDevManifest(base = '') {
  return {
    schemaVersion: 1,
    mapId: 'hust-dev',
    mapVersion: 1,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    image: svgData(mapSvg),
    markerIcon: '',
    landmarks: [
      {
        id: 'library',
        name: '图书馆',
        u: 0.36,
        v: 0.34,
        cover: coverData('图书馆', '#7d8fa3'),
        hitArea: [
          [0.21, 0.2],
          [0.5, 0.2],
          [0.5, 0.48],
          [0.21, 0.48],
        ],
      },
      {
        id: 'wutong',
        name: '梧桐语林',
        u: 0.575,
        v: 0.68,
        cover: coverData('梧桐语林', '#7f9678'),
        hitArea: [
          [0.46, 0.57],
          [0.69, 0.57],
          [0.69, 0.83],
          [0.46, 0.83],
        ],
      },
      {
        id: 'youth',
        name: '青年园',
        u: 0.16,
        v: 0.78,
        cover: coverData('青年园', '#9a8aa3'),
        hitArea: [
          [0.09, 0.71],
          [0.25, 0.71],
          [0.25, 0.87],
          [0.09, 0.87],
        ],
      },
      {
        id: 'lake',
        name: '眼镜湖',
        u: 0.75,
        v: 0.72,
        cover: coverData('眼镜湖', '#7f9aa3'),
        hitArea: [
          [0.6, 0.6],
          [0.9, 0.6],
          [0.9, 0.85],
          [0.6, 0.85],
        ],
      },
    ],
    assetBase: base,
  };
}
