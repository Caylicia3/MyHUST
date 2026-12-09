---
name: MyHUST
description: 校园地图相册的炭灰首屏外壳
colors: {mh-bg: "#161718", mh-stage: "#111213", mh-surface: "#242526", mh-text: "#f0f0ed", mh-muted: "#a3a4a1", mh-dim: "#838580", mh-line: "#ffffff14", mh-accent: "#e0d5bb", title-middle: "#c7c8c5", title-soft: "#91948f", button-bg: "#e7e7e1", button-text: "#222422", button-hover: "#fffefa", secondary-text: "#b8bab5", map-shell: "#252623", map-bar: "#282a27", preview-bg: "#eae0bc", preview-text: "#544a2c"}
typography: {display: {fontFamily: "'Segoe UI', 'Microsoft YaHei UI', 'PingFang SC', sans-serif", fontSize: "clamp(40px, 3.65vw, 66px)", fontWeight: 500, lineHeight: 1.4, letterSpacing: "-.035em"}, brand: {fontFamily: "'Segoe UI', 'Microsoft YaHei UI', 'PingFang SC', sans-serif", fontSize: "25px", fontWeight: 600, letterSpacing: "-.035em"}, headline: {fontFamily: "'Segoe UI', 'Microsoft YaHei UI', 'PingFang SC', sans-serif", fontSize: "28px", fontWeight: 400, letterSpacing: "-.025em"}, body: {fontFamily: "'Segoe UI', 'Microsoft YaHei UI', 'PingFang SC', sans-serif", fontSize: "14px", lineHeight: 2}, label: {fontFamily: "'Segoe UI', 'Microsoft YaHei UI', 'PingFang SC', sans-serif", fontSize: "13px", fontWeight: 600}, navigation: {fontFamily: "'Segoe UI', 'Microsoft YaHei UI', 'PingFang SC', sans-serif", fontSize: "13px"}, secondary: {fontFamily: "'Segoe UI', 'Microsoft YaHei UI', 'PingFang SC', sans-serif", fontSize: "12px"}, caption: {fontFamily: "'Segoe UI', 'Microsoft YaHei UI', 'PingFang SC', sans-serif", fontSize: "10px"}}
rounded: {badge: "4px", icon: "5px", button: "6px", mh-radius: "14px", stage: "16px"}
spacing: {small: "8px", compact: "12px", control: "16px", inset: "20px", group: "24px", section: "32px", stage: "40px"}
components: {button-primary: {backgroundColor: "{colors.button-bg}", textColor: "{colors.button-text}", typography: "{typography.label}", rounded: "{rounded.button}", padding: "16px 19px 16px 23px"}, button-primary-hover: {backgroundColor: "{colors.button-hover}"}, link-secondary: {textColor: "{colors.secondary-text}", typography: "{typography.secondary}", padding: "14px 0"}, icon-button: {rounded: "{rounded.icon}", size: "36px"}, navigation: {textColor: "{colors.mh-muted}", typography: "{typography.navigation}", padding: "12px 0"}, preview-label: {rounded: "{rounded.badge}", padding: "6px 9px"}, map-shell: {backgroundColor: "{colors.map-shell}", rounded: "{rounded.mh-radius}"}}
---

# Design System: MyHUST

## Overview

**Creative North Star: "展开校园回忆"**

当前实现以炭灰页面、银白文字和温暖的 demo 地图形成安静的视觉层次。大字与留白承担阅读节奏，细线和少量环境光界定操作区域；此名称概括已实现的表面，不新增品牌承诺。

本记录从 `src/app/styles.css`、`index.html` 及首屏接入说明提取。已通过 Edge 实际播放 Wealthcore 原页预览，按其连续铺开与文案退场改造地图展开，不声称逐帧复刻。当前仅为 Vite + 原生 JavaScript + CSS 首屏外壳，地图与相册正式业务后续接入。

**Key Characteristics:**
- 炭灰与银白形成清晰阅读层级。
- 固定地图画框配合低强度银色扫光。
- 控件克制，地图内容保持静止可读。

## Colors

### Primary

米金 `mh-accent` 用于品牌笔画、当前导航标记、选区和键盘焦点。银白按钮提供最明确的行动入口，悬停使用 `button-hover`。

### Neutral

`mh-bg` 是页面底色，`mh-stage` 承载左侧视觉区与展开层，`mh-surface` 为已声明的公共表面变量。`mh-text`、`mh-muted` 与两级标题色建立阅读顺序；`mh-dim` 是已声明的公共弱化色，当前没有直接消费。`mh-line` 只承担区域分隔。地图框与工具栏使用各自深色；`preview-bg`、`preview-text` 属于 demo 占位。

**The Shell Boundary Rule.** 当前外壳配色不替 C 锁定正式地图最终画风；C 提供正式画风后再协调公共变量。

## Typography

所有角色复用 `--mh-font` 的系统字体栈，不下载字体。字号按用途确定，没有等比字体标尺。主标题保持三行；前台不展示工程接入细节。

桌面层级见前置 tokens。补充小字：说明尾注（11px，字距 .04em）；地图工具栏（11px）；地图上下辅助行（10px，顶部字距 .12em、底部 .025em）；首屏底部标语（9px，.15em）。地图载入状态（13px，行高 1.8）；页脚品牌（16px，600，-.03em）。

在 ≤1100px 时，标题为 `clamp(32px, 3.7vw, 42px)`、正文 12px，地图顶行 8px、底行 9px。在 ≤760px 时，标题为 `clamp(36px, 7vw, 53px)`，品牌与区块标题 22px，正文 13px，导航 12px；地图辅助字最小 8px。这些小字是辅助说明，不承载主要操作。

## Layout

页面最小宽度（320px）、最大宽度（1920px）；桌面页边距（5%）。页头高（108px）、品牌与导航间距（50px），导航内部间距（34px）、左偏移（35px）。首屏分栏（42% / 58%，左地图、右文案），最小高度 `min(720px, calc(100svh - 186px))`。文案内边距 `clamp(60px, 7.5vh, 100px) 9% 44px 12%`；视觉区 `40px 7% 40px 8%`。

说明上下间距（29px / 34px），操作组间距（24px）；视觉区顶行与地图间距（35px），底行间距（32px）。地图比例（1000 / 620）、工具栏高（52px）、底栏最小高（43px）。下方相册挂载区页边距（5%），上内边距（76px）；只记录容器，不规定 B 的相册布局。

响应式：≥1600px 首屏最小高（760px）、文案上内边距（115px）、视觉区水平内边距（9%）。≤1100px 页头（90px），分栏（44% / 56%），首屏最小高（620px）。≤760px 改纵向，页头（84px），文案内边距 `36px 7% 42px`；视觉区外边距 `0 4%`、内边距 `30px 7% 32px`，地图比例（1000 / 700），工具栏高（44px）。相册区页边距（7%）、上内边距（50px）。

展开层使用同一地图外壳，固定覆盖视窗，无内边距，铺满整个视窗。`--mh-map-layer`（40）低于 `--mh-modal-layer`（60）；页头层级（2），跳转链接（100），原生 dialog 可在浏览器 top layer。

## Elevation & Depth

地图框阴影（`0 30px 65px #0006, 0 5px 15px #0004`）强调容器深度；按钮悬停阴影（`0 7px 24px #0004`）。展开态移除地图框阴影。环境光是深色渐变加银色透明扫光，不对地图图形增加漂浮或倾斜。

## Shapes

控件圆角轻于容器：标签、图标按钮、主按钮、地图框依次使用前置圆角 tokens。桌面视觉区仅左侧圆角（16px），移动端四角使用 `mh-radius`。导航当前项为圆点（4px），地图工具栏指示点（5px）。线性图标通常（20px）、描边（1.5px），导航图标与地图辅助图标按空间缩小。

## Components

主按钮采用紧凑银白面，图文间距（22px）；悬停上移（2px）、箭头右移（3px）。次级入口为灰色文字链接，图文间距（9px），悬停提亮。图标按钮透明底，悬停背景（`#ffffff15`）。导航以文字提亮和米金圆点标记当前项。预览标签为细边框（`1px solid #ffffff24`），不是可点选筛选器。当前没有输入框，不为未来表单编造样式。

所有按钮、链接和可聚焦容器使用米金焦点环（2px，外偏移 6px）。地图展开后保持同一个挂载节点，退出恢复滚动与焦点；B 弹层存在时 A 不消费 Esc。正式接口与所有权见 `docs/collaboration/CONTRACT.md` 和 `SHELL-HANDOFF.md`。

动效使用 `--mh-ease: cubic-bezier(.16, 1, .3, 1)`。文案进入（1.2s），标题行延迟（0 / 90 / 180ms）、说明（240ms）、操作组（310ms）；从透明度 .25、下移 22px、模糊 5px 进入。地图框从初始矩形连续展开至视窗矩形（1050ms），返回逆向收回（800ms），均采用 cubic-bezier(.76, 0, .24, 1)，文案在展开时淡出并向右退场。环境扫光（14s，ease-in-out，infinite alternate），从 `translateX(-20%) rotate(-8deg)` 到 `translateX(23%) rotate(4deg)`。交互过渡（.2–.3s）。`prefers-reduced-motion: reduce` 关闭所有动画和过渡，并将平滑滚动改为 auto。

**The Ownership Rule.** A 样式类使用 `mh-app-`，公共变量使用 `--mh-`；B/C 不修改 body 或全局控件样式。侧栏演示片段单独使用 `ds-`，不进入产品类名空间。

## Do's and Don'ts

### Do:
- Do 保留键盘焦点、减少动态偏好和地图静止可读性。
- Do 用同一地图挂载节点完成展开与收回。
- Do 将地图画风和相册业务分别留给 C 与 B。

### Don't:
- Don't 把 demo 地图当真实校园地理数据。
- Don't 把连续展开简化为直接弹出覆盖层。
- Don't 将当前外壳色彩锁定为正式地图画风。

