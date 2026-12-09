# MyHUST

基于华科平面地图的相册网页：在地图上选择位置，用图片、文字和上传的音频保存回忆。

仓库目前包含协作计划书、效果示意网页，以及首个地图首页骨架。电脑端为当前目标，数据计划保存在浏览器，并支持导出、导入备份。

## 首页骨架

采用 Vite + 原生 JavaScript + CSS。Node >=22.12，运行 `npm ci`、`npm run dev`；构建与预览使用 `npm run build`、`npm run preview`。npm 下载缓存位于本项目 `.local/npm-cache`（E 盘），不提交仓库。

首页只实现 A 的页面外壳、进场/扫光动效、地图展开与返回。地图图形来自原 demo；不含 B 的相册业务或 C 的拖动缩放。接入口、占位替换与层级说明见 [首页交接说明](docs/collaboration/SHELL-HANDOFF.md)。用户相册数据与正式地图仍待 B/C 开发。当前不发布。

## 协作计划书

计划书统一存放在 [`docs/collaboration/`](docs/collaboration/README.md)。ABC 及各自的 AI Agent 先读主协议，再读对应任务书。

| 文档 | 内容 |
|---|---|
| [主计划书与协作协议](docs/collaboration/CONTRACT.md) | 功能范围、技术建议、项目结构、接口、协作方式和验收 |
| [A 的任务书](docs/collaboration/A-TASK.md) | 页面框架、地图展开容器与模块整合 |
| [B 的任务书](docs/collaboration/B-TASK.md) | 标点、相册弹窗、下方浏览、本地保存和备份 |
| [C 的任务书](docs/collaboration/C-TASK.md) | 地图、地标封面小图、图标、地图拖动缩放及手势识别 |

开发时间为 6 天；待确认的技术与产品决定在主协议中单独列出。

地图在固定外框内支持拖动和滚轮缩放，双击展开覆盖网页。内嵌与展开两种状态都支持新增、删除标记，详细技术约定见主协议第 6.4 节。

## 效果示意网页

示意页单独存放在 [`docs/demo/`](docs/demo/README.md)，入口为 [`index.html`](docs/demo/index.html)。红、蓝、黄分别表示 A、B、C 的负责范围，可下载 HTML 后直接用浏览器打开。

此页面使用演示地图和图形占位，不代表真实校园布局或正式应用；新增演示数据刷新后还原。GitHub Pages 的发布来源可设置为 `main` 分支的 `/docs`。
