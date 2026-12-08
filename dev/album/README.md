# dev/album — B 的独立开发页

不依赖 A 的页面和 C 的真实地图，用替身地图（`dev-map.js`）和一小组示意地标（`dev-manifest.js`）跑通相册模块。

## 打开

需要一个静态服务器（ES module 和 IndexedDB 在 `file://` 下不可靠）：

```bash
npx serve .          # 或者任意静态服务器
# 打开 http://localhost:3000/dev/album/index.html
```

页面左边是替身地图，右边是浏览区/弹窗。底部有"清空本地数据"按钮。

## 无头冒烟

```bash
node dev/album/smoke-run.mjs
```

会自己起临时静态服务器、找到本机 Edge/Chrome、用 DevTools 协议打开 `smoke.html`，依次验证：
建相册 → 编辑正文 → 点标记看列表 → 打开查看 → 导出备份 → 冲突导入覆盖 → 删相册（标记保留）→ 删标记 → 空库恢复 → 两种封面生成。
最后打印 `冒烟通过` 或失败原因，退出码可直接用在 CI 里。

## 真实整合

接入 A 的页面看 `docs/collaboration/album-integration.md`；这个目录不打包进正式页面。
