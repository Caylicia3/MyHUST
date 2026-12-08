/**
 * 无头冒烟测试运行器：起一个只读静态服务器 + 用 DevTools 协议驱动本机 Edge/Chrome 打开 dev/album/smoke.html。
 * 用法：node dev/album/smoke-run.mjs [--keep-open]
 * 依赖：本机装有 Edge 或 Chrome；Node 22+（全局 fetch / WebSocket）。不需要 npm install。
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const BROWSERS = {
  win32: [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ],
  darwin: [
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ],
  linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'],
};

function findBrowser() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const candidate of BROWSERS[process.platform] ?? []) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error('没找到 Edge/Chrome，可用 CHROME_PATH 指定可执行文件');
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.zip': 'application/zip',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.webm': 'audio/webm',
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    const filePath = path.join(root, decodeURIComponent(url.pathname));
    if (!filePath.startsWith(root)) throw new Error('outside root');
    const data = await readFile(filePath);
    response.writeHead(200, {
      'content-type': types[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    response.end(data);
  } catch {
    response.writeHead(404).end('not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const pageUrl = `http://127.0.0.1:${server.address().port}/dev/album/smoke.html`;

const browser = findBrowser();
const port = 9200 + Math.floor(Math.random() * 400);
const profile = await mkdtemp(path.join(tmpdir(), 'myhust-smoke-'));

const child = spawn(
  browser,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const cleanup = async () => {
  server.close();
  child.kill();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
};

try {
  let targets = null;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      targets = await response.json();
      if (Array.isArray(targets) && targets.length > 0) break;
    } catch {
      // 浏览器还没起来
    }
    await sleep(200);
  }
  if (!targets?.length) throw new Error('DevTools 端口没有就绪');

  const page = targets.find((target) => target.type === 'page');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });

  let seq = 0;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    const resolver = pending.get(message.id);
    if (resolver) {
      pending.delete(message.id);
      resolver(message);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = (seq += 1);
      pending.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (result.error) throw new Error(JSON.stringify(result.error));
    if (result.result?.exceptionDetails) {
      throw new Error(result.result.exceptionDetails.exception?.description ?? '页面脚本异常');
    }
    return result.result?.result?.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: pageUrl });

  let title = '';
  const started = Date.now();
  while (Date.now() - started < 60000) {
    await sleep(250);
    title = await evaluate('document.title');
    if (typeof title === 'string' && title.startsWith('SMOKE_')) break;
  }
  const logs = await evaluate("document.querySelector('#out')?.textContent ?? ''");
  socket.close();

  console.log(logs || '(没有输出)');
  console.log(title.startsWith('SMOKE_OK') ? '\n冒烟通过' : `\n冒烟失败：${title}`);
  process.exitCode = title.startsWith('SMOKE_OK') ? 0 : 1;
} finally {
  await cleanup();
}
