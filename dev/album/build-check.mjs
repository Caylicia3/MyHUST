/**
 * 生产构建自检：不读 vite.config.js（避免往 node_modules/.vite-temp 写临时文件），
 * 只验证 A 首页 + B 相册 + C 地图能一起打包，且地图 SVG 被正确产出。
 * 用法：node dev/album/build-check.mjs
 */
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// 产物与缓存都放系统临时目录：不往仓库里写任何未跟踪文件。
const workDir = await mkdtemp(path.join(tmpdir(), 'myhust-build-'));
const outDir = path.join(workDir, 'dist');
const cacheDir = path.join(workDir, 'cache');

try {
  await build({
    root,
    configFile: false,
    base: './',
    logLevel: 'warn',
    cacheDir,
    build: { outDir, emptyOutDir: true },
  });

  const files = await readdir(outDir, { recursive: true });
  const list = [];
  for (const name of files) {
    const info = await stat(path.join(outDir, name));
    if (info.isFile()) list.push({ name, size: info.size });
  }
  const html = await readFile(path.join(outDir, 'index.html'), 'utf8');
  const map = list.find((item) => item.name.endsWith('.svg'));
  const js = list.find((item) => item.name.endsWith('.js'));

  const checks = [
    ['产出 index.html', list.some((item) => item.name === 'index.html')],
    ['产出脚本', Boolean(js)],
    ['产出地图 SVG', Boolean(map)],
    ['地图 SVG 体积合理（> 1MB）', Boolean(map && map.size > 1024 * 1024), map ? `${(map.size / 1048576).toFixed(2)}MB` : ''],
    ['index.html 引用脚本', /<script[^>]+src=/.test(html)],
    ['未把 8MB 地图内联进 HTML', !html.includes('1720 1499"') || html.length < 200000, `html=${html.length}B`],
  ];

  let failed = 0;
  for (const [name, ok, detail] of checks) {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' = ' + detail : ''}`);
    if (!ok) failed += 1;
  }
  console.log('');
  console.log(failed ? `构建自检失败：${failed} 项` : '构建自检通过');
  process.exitCode = failed ? 1 : 0;
} finally {
  await rm(workDir, { recursive: true, force: true }).catch(() => {});
}
