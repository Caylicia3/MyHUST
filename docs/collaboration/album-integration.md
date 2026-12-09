# 相册模块接入说明（B → A）

本文件给负责页面与地图整合的 A 看：怎么把 B 的相册模块挂进真实页面，以及 C 的地图需要满足什么。

## 1. 入口

```js
import { createAlbumApp } from '/src/album/album-app.js';

const albumApp = await createAlbumApp({
  map,                       // C 的 createCampusMap 返回值
  manifest,                  // 地图清单（见第 4 节）
  browseContainer,           // 浏览区容器（HTMLElement）
  modalContainer,            // 弹窗挂载点（HTMLElement，通常和浏览区同一层）
  config: {
    assetBase: '/maps/guanshankou/', // manifest 与图片的地址前缀，默认取 document.baseURI
    mergeDistance: 0.02,             // 点击距离已有标记多近算同一个地点（地图坐标比例）
    maxEdge: 1440,                   // 图片压缩后的长边
    quality: 0.82,                   // 图片压缩质量
  },
});

// 卸载
albumApp.destroy();
```

`createAlbumApp` 只做初始化（打开 IndexedDB、渲染已有标记与浏览区、挂 tap 监听），返回的对象没有其它必须调用的生命周期方法。

## 2. 对 C 的地图契机的依赖

`createAlbumApp` 只使用 `map` 上这些成员：

| 成员 | 用途 |
| --- | --- |
| `map.surface` | SVG `<svg>` 根元素，用于退回式点击监听 |
| `map.overlay` | `<g>`，B 的标记层挂在这里，跟着地图平移缩放一起变换 |
| `map.coordinateSize` | `{ width, height }`，地图坐标系尺寸 |
| `map.on('tap', handler)` | 单击（含触屏轻点），回传 `{ clientX, clientY, target }`；返回取消订阅函数 |
| `map.getView()` / `map.setView(view)` | `{ center: { u, v }, zoom }`，B 目前只在需要时保存视图，不强依赖 |
| `map.resize()` | 容器尺寸变化时由 A 调用 |
| `map.destroy()` | 由 A 负责调用 |

B 不在 `surface` 上注册 `click` 以外的指针监听，也不阻止冒泡；`tap` 若不存在，B 会退回监听 `surface` 的 `click`。

B 会自己监听 overlay 的 `getScreenCTM()` 变化（每 120ms 同步一次标记大小），所以 A 不需要通知缩放事件。

## 3. 数据与存储

B 独占 IndexedDB（库名 `myhust`，版本 1，对象仓库 `locations` / `albums` / `media`）。A 不要直接读写这些仓库，需要数据时用 `albumApp` 暴露的只读视图（`albumApp.albums`、`albumApp.locations`、`albumApp.store.getAllMedia()`），或者让 B 增加方法。

- 坐标一律用归一化 `u = x / width`、`v = y / height`，范围 0–1。
- 只有 B 写库；A 若要"从 URL 打开某本相册"，告诉 B 加一个 `openAlbumById(id)` 之类的入口，不要自己操作 store。
- 相册正文存在 `album.content = { schemaVersion: 1, payload: { text, author } }`；`author` 是可选的署名，查看器会渲染成 `@署名`。A 只读展示时不要依赖别的字段。

## 4. 地图清单（manifest）

```json
{
  "schemaVersion": 1,
  "mapId": "guanshankou",
  "mapVersion": "2024-10",
  "width": 1000,
  "height": 1400,
  "image": "./map.svg",
  "landmarks": [
    {
      "id": "library",
      "name": "图书馆",
      "u": 0.52,
      "v": 0.31,
      "cover": "./covers/library.jpg",
      "hitArea": [[0.48, 0.27], [0.56, 0.27], [0.56, 0.35], [0.48, 0.35]]
    }
  ],
  "markerIcon": "./marker.svg"
}
```

- `image` / `cover` / `markerIcon` 可以是相对路径（相对 `assetBase`）、`data:` URI 或绝对 URL。
- `hitArea` 是可选的归一化多边形；有它时点在地标范围内会直接打开该地点的相册列表，而不是新建一个自由点。
- 清单由 A/C 提供；B 只读，不改。

## 5. 样式

`createAlbumApp` 会往 `<head>` 注入一份 `<style>`，所有选择器都以 `mh-` 开头（`mh-dialog`、`mh-btn`、`mh-card`、`mh-marker`……），没有全局重置。A 可以覆盖配色，但不要删除这些类。

## 6. 备份

- 导出：B 生成 `myhust-backup-<时间戳>.zip` 并触发下载，包含 `manifest.json`（`format: "myhust-album-backup"`, `version: 1`）和 `media/<mediaId>`。
- 导入：通过浏览区的"导入备份"按钮选择 zip；校验失败会提示原因且不写库；ID 冲突时弹窗让用户选覆盖 / 跳过 / 保留两份。

A 不需要参与，除非要把备份入口放到别处。

## 7. 本地验证

```bash
node --test "tests/*.test.js"   # 单元测试（ZIP、备份校验、地标命中）
node dev/album/smoke-run.mjs    # 无头冒烟：建相册、编辑、查看、灯箱、导出、冲突导入、删除、恢复
node dev/album/serve.mjs 4173   # 审查用静态服务器，打开 http://127.0.0.1:4173/dev/album/index.html
```

`dev/album/index.html` 是手动开发页（替身地图 + 浏览区），不打包进正式页面。

## 8. 尚未定稿的产品问题

这些默认行为已经实现，但产品上还没拍板，接入前最好确认：

1. 删除标记时默认**不**级联删除相册（只把标记去掉，相册留在浏览区）。
2. 删除相册后，如果该地点没有相册了，标记保留但变灰（仍可点击新建）。
3. 备份导入冲突默认选"保留两份"（避免覆盖丢数据），弹窗里三个选项都可用。
4. 同一地点 `mergeDistance` 范围内再次点击会合并进已有地点，而不是另建一个。
5. 相册正文目前是纯文本，没有富文本 / Markdown。
6. 音频没有时长上限，靠 MediaRecorder 默认编码（通常是 webm/opus）。
