/**
 * A 首页 + B 相册 的整合冒烟：用 Vite 起真实首页，用 DevTools 协议驱动本机 Edge/Chrome。
 * 用法：node dev/album/integration-run.mjs
 * 依赖：已 npm install（vite）；本机装有 Edge 或 Chrome；Node 22+。
 *
 * 验证：首页初始化无异常 → 展开地图 → 真实鼠标点地图建相册 → 标记与浏览区出现
 *       → 坐标换算闭环 → 刷新后仍在 → 再点标记能打开地点弹窗。
 * 不启用 Network 域：headless 下 Network.enable + 大体积图片会让渲染进程卡死。
 */
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const shots = process.env.MYHUST_SHOTS || '';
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

const log = (message) => console.log(message);
const problems = [];
const check = (name, ok, detail = '') => {
  log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' = ' + detail : ''}`);
  if (!ok) problems.push(name);
};

// 不读 vite.config.js（会往 node_modules/.vite-temp 写临时文件），也不把缓存写进 node_modules：
// 只验证真实首页的初始化与接线，base 用默认值即可。
const vite = await createServer({
  root,
  configFile: false,
  logLevel: 'warn',
  cacheDir: path.join(tmpdir(), 'myhust-vite-cache'),
  server: { port: 0, host: '127.0.0.1', strictPort: false },
});
await vite.listen();
const address = vite.httpServer.address();
const pageUrl = `http://127.0.0.1:${address.port}/`;

const browser = findBrowser();
const port = 9400 + Math.floor(Math.random() * 400);
const profile = await mkdtemp(path.join(tmpdir(), 'myhust-integration-'));
const child = spawn(
  browser,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    `--window-size=1440,900`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const cleanup = async () => {
  child.kill();
  await vite.close().catch(() => {});
  await rm(profile, { recursive: true, force: true }).catch(() => {});
};

let socket = null;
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
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });

  let seq = 0;
  const pending = new Map();
  const consoleErrors = [];
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    const resolver = pending.get(message.id);
    if (resolver) {
      pending.delete(message.id);
      resolver(message);
      return;
    }
    if (message.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(message.params.exceptionDetails?.exception?.description ?? 'exception');
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      consoleErrors.push(message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' '));
    }
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      consoleErrors.push(`${message.params.entry.text} ${message.params.entry.url ?? ''}`.trim());
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = (seq += 1);
      pending.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const result = await Promise.race([
      send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }),
      sleep(45000).then(() => {
        throw new Error(`evaluate 超时：${expression.slice(0, 160)}`);
      }),
    ]);
    if (result.error) throw new Error(JSON.stringify(result.error));
    if (result.result?.exceptionDetails) {
      throw new Error(result.result.exceptionDetails.exception?.description ?? '页面脚本异常');
    }
    return result.result?.result?.value;
  };
  const waitFor = async (expression, label, timeout = 30000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (await evaluate(expression)) return true;
      await sleep(150);
    }
    throw new Error(`等待超时：${label}`);
  };
  const shot = async (name) => {
    if (!shots) return;
    await mkdir(shots, { recursive: true });
    const result = await send('Page.captureScreenshot', { format: 'png' });
    if (result.result?.data) await writeFile(path.join(shots, `${name}.png`), Buffer.from(result.result.data, 'base64'));
  };
  // 真实鼠标事件：不能用 element.click() 冒充
  const clickAt = async (x, y) => {
    const base = { x, y, button: 'left', clickCount: 1, buttons: 1 };
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...base });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...base, buttons: 0 });
  };
  const rectOf = (selector) =>
    evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    })()`);
  const clickSelector = async (selector) => {
    const rect = await rectOf(selector);
    if (!rect || !rect.w || !rect.h) throw new Error(`点不到：${selector}`);
    await clickAt(rect.x, rect.y);
    return rect;
  };
  const clickByText = async (text) => {
    const rect = await evaluate(`(() => {
      const el = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    })()`);
    if (!rect || !rect.w || !rect.h) throw new Error(`点不到按钮：${text}`);
    await clickAt(rect.x, rect.y);
    return rect;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pageUrl });

  // 1. 初始化
  await waitFor('Boolean(window.myHUST?.albumApp)', '首页初始化');
  const boot = await evaluate(`(() => {
    const { map, albumApp } = window.myHUST;
    return {
      surface: Boolean(map.surface?.isConnected),
      overlay: Boolean(map.overlay?.isConnected),
      size: map.coordinateSize,
      browse: Boolean(document.querySelector('#browse-container .mh-browse')),
      dialog: Boolean(document.querySelector('#modal-container dialog.mh-dialog')),
      markers: document.querySelectorAll('#map-container .mh-marker').length,
      empty: Boolean(document.querySelector('#browse-container .mh-empty')),
      busy: document.querySelector('#map-container')?.getAttribute('aria-busy'),
      dialogs: [...document.querySelectorAll('dialog')].map((d) => d.className + '@' + (d.parentElement?.id || d.parentElement?.tagName)),
    };
  })()`);
  check('地图 surface 已挂载', boot.surface);
  check('地图 overlay 已挂载', boot.overlay);
  check('坐标尺寸来自 C 的 SVG', boot.size?.width === 1720 && boot.size?.height === 1499, JSON.stringify(boot.size));
  check('B 浏览区已挂到 #browse-container', boot.browse);
  check('B 弹窗挂在 #modal-container', boot.dialog, boot.dialogs.join(','));
  check('空库时显示空状态', boot.empty);
  check('地图 aria-busy 已复位', boot.busy === 'false', String(boot.busy));
  await shot('01-home');

  // 2. 展开地图（真实点击首页按钮）
  await clickSelector('#explore-map');
  await waitFor(
    `document.querySelector('#map-shell').classList.contains('mh-app-map-expanded')`,
    '地图展开',
  );
  await sleep(1800); // 等展开动画结束，外壳才会打开交互
  const expanded = await evaluate(`(() => {
    const r = document.querySelector('#map-container').getBoundingClientRect();
    return { w: r.width, h: r.height, view: window.myHUST.map.getView() };
  })()`);
  check('展开后地图铺满视口', expanded.w > 1300 && expanded.h > 700, `${Math.round(expanded.w)}x${Math.round(expanded.h)}`);
  check('展开后取景为 fit 且可缩放', Number(expanded.view.zoom) === 1, JSON.stringify(expanded.view));
  await shot('02-expanded');

  // 3. 真实鼠标点地图空白处 -> 新建相册弹窗
  const target = await evaluate(`(() => {
    const r = document.querySelector('#map-container').getBoundingClientRect();
    return { x: Math.round(r.left + r.width * 0.42), y: Math.round(r.top + r.height * 0.46) };
  })()`);
  const probe = await evaluate(`(() => {
    const el = document.elementFromPoint(${target.x}, ${target.y});
    return {
      tag: el?.tagName ?? null,
      inSurface: Boolean(el?.closest?.('#map-container svg')),
    };
  })()`);
  log('probe = ' + JSON.stringify(probe));
  await clickAt(target.x, target.y);
  await waitFor(
    `Boolean(document.querySelector('#modal-container dialog[open] .mh-input'))`,
    '新建相册弹窗',
  );
  const dialogTitle = await evaluate(`document.querySelector('#modal-container .mh-dialog-title')?.textContent ?? ''`);
  check('点击地图弹出新建相册', dialogTitle.includes('新建相册'), dialogTitle);

  // 4. 填标题（真实点击聚焦 + 键盘输入）并保存
  await clickSelector('#modal-container .mh-input');
  await send('Input.insertText', { text: '整合冒烟相册' });
  const typed = await evaluate(`document.querySelector('#modal-container .mh-input').value`);
  check('标题已输入', typed === '整合冒烟相册', typed);
  await shot('03-editor');
  await clickByText('保存相册');
  await waitFor('window.myHUST.albumApp.albums.length === 1', '相册落库');

  // 5. 标记、浏览区、封面、坐标闭环
  const saved = await evaluate(`(() => {
    const { albumApp, map } = window.myHUST;
    const location = albumApp.locations[0];
    const album = albumApp.albums[0];
    const size = map.coordinateSize;
    const point = albumApp.markerLayer.toClient(location.u * size.width, location.v * size.height);
    const cover = albumApp.mediaCache.get(album.coverMediaId);
    const img = document.querySelector('#browse-container .mh-card img');
    return {
      locations: albumApp.locations.length,
      albums: albumApp.albums.length,
      markers: document.querySelectorAll('#map-container .mh-marker').length,
      cards: document.querySelectorAll('#browse-container .mh-card').length,
      title: album.title,
      text: album.content?.payload?.text ?? null,
      coverKind: cover?.kind ?? null,
      coverSize: cover ? [cover.width, cover.height] : null,
      point,
      tap: ${JSON.stringify(target)},
      dialogOpen: Boolean(document.querySelector('#modal-container dialog[open]')),
      cardImg: img ? { w: img.naturalWidth, h: img.naturalHeight } : null,
    };
  })()`);
  check('生成 1 个地点 + 1 本相册', saved.locations === 1 && saved.albums === 1, `${saved.locations}/${saved.albums}`);
  check('地图上出现 1 个标记', saved.markers === 1, String(saved.markers));
  check('浏览区出现 1 张卡片', saved.cards === 1, String(saved.cards));
  check('相册标题正确', saved.title === '整合冒烟相册', saved.title);
  check('封面由地图底图裁出', saved.coverKind === 'cover' && saved.coverSize?.[0] === 320, `${saved.coverKind} ${JSON.stringify(saved.coverSize)}`);
  check('卡片封面图已渲染', saved.cardImg?.w === 320, JSON.stringify(saved.cardImg));
  check('保存后弹窗已关闭', !saved.dialogOpen);
  const drift = Math.hypot(saved.point.x - saved.tap.x, saved.point.y - saved.tap.y);
  check('点击点与标记坐标一致（误差 < 3px）', drift < 3, drift.toFixed(2) + 'px');
  await shot('04-saved');

  // 6. 刷新后仍在（IndexedDB 持久化）
  await send('Page.reload', { ignoreCache: true });
  await waitFor('Boolean(window.myHUST?.albumApp)', '刷新后重新初始化');
  const afterReload = await evaluate(`(() => {
    const { albumApp } = window.myHUST;
    return {
      albums: albumApp.albums.length,
      locations: albumApp.locations.length,
      cards: document.querySelectorAll('#browse-container .mh-card').length,
      markers: document.querySelectorAll('#map-container .mh-marker').length,
    };
  })()`);
  check('刷新后相册仍在', afterReload.albums === 1 && afterReload.cards === 1, JSON.stringify(afterReload));
  check('刷新后标记仍在', afterReload.markers === 1, String(afterReload.markers));

  // 7. 再展开地图，真实点击已有标记 -> 地点弹窗
  await clickSelector('#explore-map');
  await waitFor(`document.querySelector('#map-shell').classList.contains('mh-app-map-expanded')`, '再次展开');
  await sleep(1800);
  const markerPoint = await evaluate(`(() => {
    const { albumApp, map } = window.myHUST;
    const location = albumApp.locations[0];
    const size = map.coordinateSize;
    const p = albumApp.markerLayer.toClient(location.u * size.width, location.v * size.height);
    return { x: p.x, y: p.y - 30 };
  })()`);
  await clickAt(Math.round(markerPoint.x), Math.round(markerPoint.y));
  await waitFor(
    `Boolean(document.querySelector('#modal-container dialog[open] .mh-dialog-title'))`,
    '地点弹窗',
  );
  const placeTitle = await evaluate(`document.querySelector('#modal-container .mh-dialog-title')?.textContent ?? ''`);
  const placeSub = await evaluate(`document.querySelector('#modal-container .mh-dialog-sub')?.textContent ?? ''`);
  check('点击标记打开地点弹窗', placeTitle.length > 0 && placeSub.includes('1'), `${placeTitle} / ${placeSub}`);
  await shot('05-location');

  // 8. 关闭弹窗 + Esc 收起地图
  await clickSelector('#modal-container .mh-icon-btn');
  await waitFor(`!document.querySelector('#modal-container dialog[open]')`, '弹窗关闭');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await waitFor(`document.querySelector('#map-overlay').hidden === true`, '地图收起');
  check('Esc 能收起地图', true);

  // 9. 全程无脚本错误
  const realErrors = consoleErrors.filter((item) => !/favicon/i.test(item));
  check('全程无脚本错误', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));

  log('');
  log(problems.length ? `整合冒烟失败：${problems.join('、')}` : '整合冒烟通过');
  process.exitCode = problems.length ? 1 : 0;
} catch (error) {
  console.error('整合冒烟中断：', error);
  process.exitCode = 1;
} finally {
  socket?.close();
  await cleanup();
}
