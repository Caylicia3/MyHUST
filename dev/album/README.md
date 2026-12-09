# dev/album — B 的独立开发页

不依赖 A 的页面和 C 的真实地图，用替身地图（`dev-map.js`）和一小组示意地标（`dev-manifest.js`）跑通相册模块。

## 打开

需要一个静态服务器（ES module 和 IndexedDB 在 `file://` 下不可靠），仓库自带一个零依赖的：

```bash
node dev/album/serve.mjs 4173
# 打开 http://127.0.0.1:4173/dev/album/index.html
```

页面顶部是「华科物语 · 拾光地图」+ 替身地图，下面是「我的拾光」浏览区；点地图上的建筑或空地开始记录，弹窗叠在地图上。

## 无头冒烟

```bash
node dev/album/smoke-run.mjs
```

会自己起临时静态服务器、找到本机 Edge/Chrome、用 DevTools 协议打开 `smoke.html`，依次验证：
建相册 → 编辑正文 → 点标记看列表 → 打开查看 → 点缩略图/封面开灯箱 → 导出备份 → 冲突导入覆盖 → 删相册（标记保留）→ 删标记 → 空库恢复 → 两种封面生成。
最后打印 `冒烟通过` 或失败原因，退出码可直接用在 CI 里。

## 单元测试

```bash
node --test "tests/*.test.js"
```

Node 24 下不能把 `tests` 目录直接传给 `node --test`（会被当成模块路径），用 glob。

## 真实整合

接入 A 的页面看 `docs/collaboration/album-integration.md`；这个目录不打包进正式页面。
