# 首页骨架接入说明

2026-12-08 动效修正：地图现位于首屏左侧。展开以同一容器的连续尺寸/位置动画铺满视窗（1050ms），返回逆向收回（800ms），无屏幕截图或第二个地图实例。CSS 支持减少动态偏好；动画可被 Esc 反向打断。A 在切换前后调用 map.resize()。占位地图只保留双击触发 expand-request，不再监听单击；正式接入后单击由 C 过滤手势后以 tap 分发给 B，A 不在地图上加任何点击监听，不擅改协议的选点含义；展开按钮及 C 的 expand-request 保持原接口。

2026-12-08 协议加固：src/main.js 已按协议 6.3 的顺序固定为“容器就绪 → 加载清单 → 创建地图 → 外壳接线 → 创建相册模块”，占位阶段只把第 2、4 步留成注释；任一阶段失败都会按 B → A → C 顺序回滚并显示可理解的错误。pagehide 同样按 albumApp → shell → map 顺序卸载。

本阶段仅实现 A 的首屏外壳，用户已确认 Vite + npm + 原生 JavaScript + CSS。正式业务仍按 CONTRACT.md 由 B/C 各自开发。现有 docs/demo 不变。

## 运行

Node >=22.12，使用 npm ci、npm run dev、npm run build、npm run preview。基础路径集中在 vite.config.js；部署子路径时设置 MYHUST_BASE。当前不发布。

## 接入口

| 挂载点 | 用途 |
|---|---|
| #map-container | C 地图挂载容器 |
| #browse-container | B 相册浏览区；接入时移除占位内容 |
| #modal-container | B 的全页面弹层，层级高于地图展开层 |
| #map-overlay | A 地图展开层，不供 B/C 重建模块 |

src/app/preview-map.js 和 src/app/assets/demo-map.svg 是 A 的可删除占位。SVG 从 docs/demo/index.html 的 defs 与 campus 图形提取，未复制 demo 标点或相册脚本。不是真实校园地图。

preview-map 只提供本页面使用的 surface、空 overlay、coordinateSize、on、resize 和 destroy；不是完整 C 接口，没有拖动、缩放、tap、getView 或 setView。它只在双击时发 expand-request，不发 tap。不应让 B 依赖它开发正式选点。B 独立开发仍按协议使用完整测试适配器。

## 正式替换

src/main.js 已按协议顺序搭好骨架，正式接入只需替换两处 import（`./map/index.js`、`./album/index.js`）与两行调用：加载 C 清单、调用 createCampusMap({ container, manifest })、将同一 map 交给 connectMapShell({ map })，再调用 createAlbumApp({ map, manifest, browseContainer, modalContainer, config })。不解析 B 的 content.payload。导入路径以 C/B 实际交付文件为准，接口签名不变。

清单中的资源路径相对于清单 URL 解析；C 正式素材放 public/campus/。不要将占位 SVG 路径当正式素材清单。

C 双击识别发 expand-request，A 监听并移动同一地图外壳到覆盖层，返回原占位并恢复页面滚动及焦点；切换后调用 map.resize()。正式图层不做装饰性漂浮或倾斜，以保持点选稳定。

初始化或卸载顺序：B 先 destroy，再卸载 A 接线，最后 C destroy。B 弹窗使用原生 dialog，或在 #modal-container 中明确 aria-modal="true"；有弹窗时 A 不消费 Esc。B 的自定义弹层自行管理焦点与背景隔离。

## 样式边界

A 的 CSS 前缀 mh-app；公共变量以 --mh- 开头。B/C 不修改 body 或全局控件样式。--mh-map-layer 为 40，--mh-modal-layer 为 60；原生 dialog 可使用浏览器 top layer。

当前炭灰/银白/米金是用户指定 Wealthcore 参考后的首屏外壳方向，不替 C 决定地图最终画风。C 提供画风后再协调公共变量。

## 当前不提供

新增、删除标记，相册编辑、浏览动效、IndexedDB 与备份，地图拖动与缩放。页面不显示这些功能已经完成，也不显示虚构的相册数量。
