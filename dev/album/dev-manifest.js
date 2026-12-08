/** 开发用 manifest：一张示意图 + 四个地标，全部内联，离线可跑。 */

export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 1400;

const mapSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${MAP_WIDTH}" height="${MAP_HEIGHT}" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}">
  <rect width="${MAP_WIDTH}" height="${MAP_HEIGHT}" fill="#efe7d6"/>
  <g fill="#e3d7c0">
    <rect x="0" y="120" width="${MAP_WIDTH}" height="60"/>
    <rect x="0" y="640" width="${MAP_WIDTH}" height="48"/>
    <rect x="0" y="1120" width="${MAP_WIDTH}" height="54"/>
    <rect x="180" y="0" width="56" height="${MAP_HEIGHT}"/>
    <rect x="760" y="0" width="62" height="${MAP_HEIGHT}"/>
  </g>
  <g fill="#cfdcc4" stroke="#b6c7a8">
    <rect x="300" y="220" width="360" height="300"/>
    <rect x="360" y="760" width="280" height="260"/>
    <rect x="120" y="1200" width="300" height="160"/>
  </g>
  <g fill="#b9cfe0" stroke="#9db8cc">
    <ellipse cx="620" cy="1200" rx="190" ry="110"/>
  </g>
  <g font-family="serif" font-size="26" fill="#8a7a5e" text-anchor="middle">
    <text x="480" y="300">图书馆</text>
    <text x="500" y="820">梧桐语林</text>
    <text x="270" y="1230">青年园</text>
    <text x="620" y="1240" font-size="22">眼镜湖</text>
    <text x="500" y="700" font-size="30" fill="#6b5a3e">华中科技大学 · 示意</text>
  </g>
</svg>`;

function svgData(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function coverData(title, color) {
  return svgData(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><rect width="320" height="320" fill="${color}"/><text x="160" y="176" font-family="serif" font-size="34" fill="#fdf8ec" text-anchor="middle">${title}</text></svg>`,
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
        u: 0.48,
        v: 0.29,
        cover: coverData('图书馆', '#2f4b8f'),
        hitArea: [
          [0.3, 0.16],
          [0.66, 0.16],
          [0.66, 0.37],
          [0.3, 0.37],
        ],
      },
      {
        id: 'wutong',
        name: '梧桐语林',
        u: 0.5,
        v: 0.63,
        cover: coverData('梧桐语林', '#3f6b47'),
        hitArea: [
          [0.36, 0.54],
          [0.64, 0.54],
          [0.64, 0.73],
          [0.36, 0.73],
        ],
      },
      {
        id: 'youth',
        name: '青年园',
        u: 0.27,
        v: 0.9,
        cover: coverData('青年园', '#8a5a9e'),
        hitArea: [
          [0.12, 0.83],
          [0.4, 0.83],
          [0.4, 0.97],
          [0.12, 0.97],
        ],
      },
      {
        id: 'lake',
        name: '眼镜湖',
        u: 0.62,
        v: 0.86,
        cover: coverData('眼镜湖', '#3d6b8c'),
        hitArea: [
          [0.44, 0.78],
          [0.8, 0.78],
          [0.8, 0.94],
          [0.44, 0.94],
        ],
      },
    ],
    assetBase: base,
  };
}
