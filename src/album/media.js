/** 图片压缩与音频录制：B 自己的媒体准备工具。 */

const IMAGE_MAX_EDGE = 1440;
const IMAGE_QUALITY = 0.82;

/** 读取图片尺寸，失败返回 null。 */
export function readImageSize(source) {
  return new Promise((resolve) => {
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    const image = new Image();
    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
      if (typeof source !== 'string') URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      resolve(null);
      if (typeof source !== 'string') URL.revokeObjectURL(url);
    };
    image.src = url;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('图片编码失败'))), type, quality);
  });
}

/**
 * 压缩图片：长边不超过 maxEdge，输出 jpeg（透明图保留 png）。
 * @param {File | Blob} file
 * @param {{ maxEdge?: number, quality?: number }} [options]
 */
export async function compressImage(file, options = {}) {
  const maxEdge = options.maxEdge ?? IMAGE_MAX_EDGE;
  const quality = options.quality ?? IMAGE_QUALITY;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const keepAlpha = file.type === 'image/png' || file.type === 'image/webp';
  const type = keepAlpha ? 'image/png' : 'image/jpeg';
  const blob = await canvasToBlob(canvas, type, keepAlpha ? undefined : quality);
  if (!blob) throw new Error('图片压缩失败');
  return { blob, width, height, mime: blob.type || type };
}

/** 从原始文件里判断是不是可以当封面用的图片。 */
export function isImage(file) {
  return Boolean(file && typeof file.type === 'string' && file.type.startsWith('image/'));
}

export function isAudio(file) {
  return Boolean(file && typeof file.type === 'string' && file.type.startsWith('audio/'));
}

/**
 * 录音（可选功能，浏览器不支持时返回 null）。
 * stop() 返回 { blob, mime, duration }。
 */
export function createAudioRecorder() {
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
  let recorder = null;
  let chunks = [];
  let startedAt = 0;

  return {
    get active() {
      return recorder?.state === 'recording';
    },
    async start() {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      startedAt = performance.now();
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.start();
      this._stream = stream;
    },
    async stop() {
      if (!recorder || recorder.state !== 'recording') return null;
      const finished = new Promise((resolve) => {
        recorder.onstop = () => resolve();
      });
      recorder.stop();
      await finished;
      this._stream?.getTracks().forEach((track) => track.stop());
      const mime = recorder.mimeType || 'audio/webm';
      const blob = new Blob(chunks, { type: mime });
      const duration = (performance.now() - startedAt) / 1000;
      recorder = null;
      return { blob, mime, duration };
    },
    cancel() {
      try {
        recorder?.stop();
      } catch {
        /* 忽略 */
      }
      this._stream?.getTracks().forEach((track) => track.stop());
      recorder = null;
      chunks = [];
    },
  };
}
