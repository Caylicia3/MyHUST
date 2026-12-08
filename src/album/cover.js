/**
 * 封面生成（CONTRACT 7.2）：
 *   - 地标相册：用 C 提供的建筑小图 landmark.cover；
 *   - 非地标：从 manifest.image 这张完整底图上裁一块方形，不截屏、不带按钮和标记。
 */

import { readImageSize } from './media.js';

function resolveUrl(path, base) {
  if (!path) return '';
  if (/^(data:|blob:|https?:)/.test(path)) return path;
  const origin = base || document.baseURI;
  try {
    return new URL(path, origin).href;
  } catch {
    return path;
  }
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('图片加载失败：' + url));
    image.src = url;
  });
}

function toBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('封面编码失败'))), 'image/jpeg', 0.85);
  });
}

/** 把图片按 cover 方式画进 size×size 的画布并导出 Blob。 */
async function drawCover(url, size = 320, focal = { x: 0.5, y: 0.5 }) {
  const image = await loadImage(url);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f4efe4';
  ctx.fillRect(0, 0, size, size);
  const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const dx = (size - width) * focal.x;
  const dy = (size - height) * focal.y;
  ctx.drawImage(image, dx, dy, width, height);
  const blob = await toBlob(canvas);
  return { blob, width: size, height: size, mime: 'image/jpeg' };
}

/**
 * 由地点生成封面。
 * @param {{ manifest: any, manifestBase?: string, location: any, landmark?: any }} options
 * @returns {Promise<{blob: Blob, width: number, height: number, mime: string} | null>}
 */
export async function buildCover({ manifest, manifestBase, location, landmark }) {
  const base = manifestBase || document.baseURI;

  if (landmark?.cover) {
    try {
      return await drawCover(resolveUrl(landmark.cover, base), 320);
    } catch {
      /* 小图加载失败就退回底图裁图 */
    }
  }

  const mapUrl = resolveUrl(manifest?.image, base);
  if (!mapUrl) return null;
  try {
    const size = await readImageSize(mapUrl);
    if (!size) return null;
    const image = await loadImage(mapUrl);
    const width = size.width;
    const height = size.height;
    // 以点击点为中心裁一块方形，边长约为底图短边的 1/5，并夹在合理范围
    const side = Math.max(96, Math.min(width, height) * 0.22);
    const half = side / 2;
    const cx = location.u * width;
    const cy = location.v * height;
    const sx = Math.min(width - side, Math.max(0, cx - half));
    const sy = Math.min(height - side, Math.max(0, cy - half));

    const canvas = document.createElement('canvas');
    const output = 320;
    canvas.width = output;
    canvas.height = output;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, sx, sy, side, side, 0, 0, output, output);
    const blob = await toBlob(canvas);
    return { blob, width: output, height: output, mime: 'image/jpeg' };
  } catch {
    return null;
  }
}

/** 没有封面时的占位图（纯前端生成，不落库）。 */
export function placeholderCoverDataUrl(text = 'MyHUST') {
  const label = String(text).slice(0, 8).replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320">
    <rect width="320" height="320" fill="#efe7d8"/>
    <circle cx="160" cy="146" r="54" fill="#d9cbb2"/>
    <text x="160" y="164" font-family="serif" font-size="26" fill="#6b5a3e" text-anchor="middle">${label}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
