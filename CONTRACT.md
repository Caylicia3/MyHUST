# 契约（CONTRACT）

> 这是三个人之间的约定。**改这个文件必须三人都同意**，改完在群里说一声。
> 目的只有一个：让三个人能同时动手，而不是互相等。

---

## 0. 项目目标与范围

**一句话**：一个能在浏览器里逛的华中科技大学 3D 校园，可以在任意地点贴上自己的照片和日记。

**5 天内必须成立（保底清单）**

1. 能拖拽旋转、缩放、平移地逛校园
2. 能搜楼名 / 地点名，一键飞过去
3. 能点一个地点，传照片、写日记，保存后原地长出一张卡片
4. 能导出 / 导入备份（因为是纯本地方案）

**5 天内明确不做**

- 后端、登录、云存储、分享链接
- 雨 / 雪等天气粒子
- 权限体系、访客模式
- 同济校区（数据里留好扩展位，但不做）

**加分项（Day 5 有时间再做，没时间就砍）**

- 季节 / 昼夜切换（做轻量版：只换颜色变量，不做复杂光照）
- 移动端触控适配
- 纠错模式的「拖动平移」

---

## 1. 目录归属（最重要的一条）

**只改自己目录下的文件。要动别人的目录，先在群里说。**

| 目录 | 负责人 | 放什么 |
|---|---|---|
| `src/scene/` | **A** | Three.js 场景、相机、光照、材质、楼体生成、树 / 路 / 水、季节昼夜 |
| `src/ui/` | **C** | 面板、搜索、筛选、卡片、日记详情、表单、样式 |
| `src/store/` | **C** | 本地存储（IndexedDB + localStorage）、导入导出 |
| `data/campus/` | **B** | 校园数据（楼、路、绿地、水体、树） |
| `data/campus/patches/` | **每人一个文件** | 纠错模式导出的补丁，**按 GitHub 用户名命名，永不冲突** |
| `src/bridge/` | **共同** | A 与 C 之间的接口。**只改签名不改实现**，改签名要三人都同意 |
| `scripts/` | **B** | 数据处理脚本（合并补丁等） |
| `src/main.js` | **A** | 入口：加载 campus 数据 → 创建 bridge 与 store → 挂载 UI |
| 根目录配置文件 | **A** | `package.json`、`vite.config.js`、`index.html` |

> A 负责在 **Day 1 中午前** push 一个能跑的 Vite 骨架（哪怕只有一个空场景），
> 否则 B 和 C 无法开工。这是 A 的第一优先级。

### 1.1 入口的接线约定

`src/main.js`（A 维护）大致长这样，C 按这个签名提供 `createUI`：

```js
import { createBridge } from './bridge/index.js';
import { createLocalStore } from './store/index.js';   // C 实现
import { createUI } from './ui/index.js';              // C 实现
import { loadCampus } from './scene/loadCampus.js';    // A 实现：读 data/campus/ 并合并

const campus = await loadCampus();
const store = createLocalStore();
await store.ready;

const bridge = createBridge({ container: document.getElementById('scene'), campus });
const ui = createUI({ bridge, store, campus });   // 返回 { destroy() }

await bridge.ready;
bridge.setMemories(await store.list());
```

**C 需要交付的两个入口**：

- `createLocalStore()` → 见第 4.3 节
- `createUI({ bridge, store, campus })` → 返回 `{ destroy() }`，自己往 `document.body` 里挂 UI 容器

---

## 2. 坐标系（所有人必须统一）

- 单位：**米**。
- 原点：校园中心（具体经纬度写在 `data/campus/index.json` 的 `origin` 字段，**由 B 核实后填写**）。
- 轴向：**X = 东（东为正）**，**Z = 南（南为正）**，**Y = 上**。所以「北」是 `-Z`。
- **不要在业务代码里出现经纬度**。经纬度只在 B 的数据生产阶段用，产出物一律是米制平面坐标。
  这样以后换数据源，渲染层完全不用改。
- 视角约定：相机默认俯角约 45°，俯仰限制在 `5° ~ 85°`，不能钻到地下。

---

## 3. 校园数据契约：`data/campus/`

### 3.1 文件划分

```
data/campus/
  index.json            # 元信息：原点、范围、枚举字典
  buildings/
    main.json           # 主校区（由 B 决定怎么再细分文件）
    east.json           # 东区
  roads.json            # 路网
  greens.json           # 绿地 / 操场
  waters.json           # 水体
  trees.json            # 显式指定的树（少量）
  patches/              # 纠错补丁，每人一个文件
```

**所有 `*.json` 一律 2 空格缩进、UTF-8、不要注释、不要尾随逗号。**

> ⚠️ 当前仓库里的 `buildings/main.json`、`roads.json`、`greens.json`、`waters.json`、`trees.json`
> **全部是占位数据**：楼名是真实校内地名，但坐标、轮廓、层数都是随手编的。
> 它们的唯一用途是让 A 在 Day 1 就能调试渲染、让 C 能调试界面。
> **B 开工后整份替换，不要在占位数据上修修补补。**
> 字段里有 `_warning` 的键是给人看的说明，渲染层必须忽略所有以 `_` 开头的键。

### 3.2 `index.json`

```json
{
  "version": 1,
  "origin": { "lat": 0, "lng": 0, "note": "待 B 核实后填写：主校区中心，GCJ-02" },
  "bounds": { "minX": -1100, "maxX": 1100, "minZ": -800, "maxZ": 800 },
  "categories": {
    "teaching": "教学",
    "library": "图书馆",
    "dorm": "宿舍",
    "canteen": "食堂",
    "sports": "运动",
    "lab": "实验",
    "admin": "行政",
    "gate": "校门",
    "scenery": "景观",
    "medical": "医疗",
    "other": "其他"
  }
}
```

`bounds` 用来限制相机平移范围，也用来画地面。A 读它，不要写死数字。

### 3.3 建筑：`buildings/*.json`

```json
{
  "area": "main",
  "buildings": [
    {
      "id": "b001",
      "name": "图书馆",
      "category": "library",
      "alias": ["主图", "老图书馆"],
      "footprint": [[-40, -30], [40, -30], [40, 30], [-40, 30]],
      "levels": 5,
      "height": null,
      "roof": "flat",
      "note": ""
    }
  ]
}
```

字段约定：

| 字段 | 必填 | 类型 | 说明 |
|---|---|---|---|
| `id` | ✅ | string | 全局唯一，`b` + 三位数字，**永不复用、永不重排** |
| `name` | ✅ | string | 正式名，用于标签和搜索 |
| `category` | ✅ | string | 必须是 `index.json` 里 `categories` 的 key |
| `alias` | ❌ | string[] | 别名 / 简称，搜索用 |
| `footprint` | ✅ | number[][] | 俯视轮廓，`[x, z]` 数组。**首尾自动闭合，不要重复首点**。支持凹多边形（L 形、U 形），**不支持带洞** |
| `levels` | ✅ | int | 层数，≥1 |
| `height` | ❌ | number \| null | 建筑总高（米）。`null` 时由 A 按层高推算（见下） |
| `roof` | ✅ | string | `flat` \| `gable` \| `hip` \| `shed` |
| `note` | ❌ | string | 备注，比如「位置不确定，待核对」 |

**层高推算规则（A 实现，B 不用填）**：当 `height` 为 `null` 时，
`height = levels × 层高`，层高默认 `teaching/library/lab/admin = 3.6`，`dorm/canteen = 3.0`，其他 `3.3`。
体育场馆这类特殊形状，直接给 `height` 数值。

**`id` 一旦合并进 main 就不许改。** 改名改分类都不影响 id，这样 C 的回忆记录不会指错楼。

### 3.4 路网：`roads.json`

```json
{
  "roads": [
    { "id": "r001", "name": "梧桐路", "kind": "main", "width": 8, "path": [[-200, 0], [300, 0]] }
  ]
}
```

`kind`：`main`（主路）/ `sub`（支路）/ `walk`（步道）。`width` 单位米。

### 3.5 绿地：`greens.json`

```json
{
  "greens": [
    { "id": "g001", "name": "青年园", "kind": "park", "polygon": [[-100, -80], [100, -80], [100, 80], [-100, 80]] }
  ]
}
```

`kind`：`park`（绿地）/ `lawn`（草坪）/ `field`（操场）/ `plaza`（广场）。

### 3.6 水体：`waters.json`

```json
{
  "waters": [
    { "id": "w001", "name": "", "polygon": [[-30, -20], [30, -20], [30, 20], [-30, 20]] }
  ]
}
```

### 3.7 树：`trees.json`

**不要手工摆几千棵树**，用规则生成：

```json
{
  "rules": [
    { "along": "r001", "spacing": 12, "offset": 5, "kind": "round" },
    { "in": "g001", "density": 0.02, "kind": "mix" }
  ],
  "trees": [
    { "x": 10, "z": 20, "kind": "conifer", "scale": 1.2 }
  ]
}
```

`kind`：`round`（圆冠）/ `tall`（高冠）/ `conifer`（锥形）/ `mix`（随机混合）。
`along` 填路 id，`in` 填绿地 id。`offset` 是离路中心线的距离（米），`density` 是每平方米棵数。
A 负责实现生成逻辑；B 只写规则。显式 `trees` 用于个别标志性位置。

---

## 4. 回忆记录契约

### 4.1 记录结构

```json
{
  "version": 1,
  "items": [
    {
      "id": "m_1730000000000_ab12",
      "target": { "type": "building", "id": "b001" },
      "title": "在这里背了一整个夏天的书",
      "text": "四楼靠窗那个位置，空调特别足。",
      "photos": [
        { "id": "p_1730000000001", "name": "IMG_001.jpg", "w": 1600, "h": 1200, "key": "p_1730000000001" }
      ],
      "date": "2024-06-21",
      "mood": "怀念",
      "tags": ["图书馆", "夏天"],
      "visibility": "private",
      "createdAt": "2026-12-08T10:00:00+08:00"
    }
  ]
}
```

字段约定：

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | ✅ | `m_` + 时间戳 + 4 位随机，生成后永不修改 |
| `target` | ✅ | 两种形态二选一：<br>`{"type":"building","id":"b001"}` 贴在楼上<br>`{"type":"point","x":12.5,"z":-40.2}` 贴在地面任意点 |
| `title` | ✅ | 一句话标题 |
| `text` | ❌ | 日记正文，可为空 |
| `photos` | ✅ | 可以是空数组（纯文字日记） |
| `photos[].key` | ✅ | 照片在 IndexedDB 里的键。**记录里不存 base64** |
| `date` | ✅ | `YYYY-MM-DD`，回忆发生的日期（不是上传日期） |
| `mood` | ❌ | 心情词，自由填写 |
| `tags` | ❌ | string[] |
| `visibility` | ✅ | 5 天内固定为 `"private"`，字段先留着 |
| `createdAt` | ✅ | ISO 8601，带时区 |

**照片处理约定（C 实现）**：上传后在浏览器里用 canvas 压缩到长边 ≤ 1600px、输出 `image/webp`（质量 0.82），
同时生成一张 320px 缩略图。**存进 IndexedDB 的只有这两张**，记录里只存 `key`。
原因：base64 塞进 localStorage 几 MB 就爆。

### 4.2 备份文件格式

导出的是一个 `.zip`？**不，统一为单个 JSON**，方便排查：

```json
{
  "format": "hust-3d-album-backup",
  "version": 1,
  "exportedAt": "2026-12-12T18:00:00+08:00",
  "items": [ /* 同 4.1 */ ],
  "blobs": {
    "p_1730000000001": "data:image/webp;base64,..."
  }
}
```

导出时把照片转成 base64 一起写进 `blobs`；导入时再还原进 IndexedDB。

### 4.3 本地存储接口：`src/store/`（C 实现）

```js
const store = createLocalStore();
await store.ready;                        // 打开 IndexedDB 后 resolve

// —— 记录 ——
await store.list();                       // -> items[]（按 createdAt 倒序）
await store.get(id);                      // -> item | null
await store.add(item);                    // -> item
await store.update(id, patch);            // -> item
await store.remove(id);                   // 同时删掉它名下的照片

// —— 照片 ——
await store.putPhoto(blob);               // -> { key, w, h }，key 由 store 生成
await store.getPhoto(key);                // -> Blob | null（完整图）
await store.getThumb(key);                // -> Blob | null（320px 缩略图）
await store.removePhoto(key);

// —— 备份 ——
await store.exportAll();                  // -> 第 4.2 节的备份对象
await store.importAll(backup, { merge: true });  // merge=true 时同 id 覆盖，不删除已有
await store.clear();                      // 清空（界面上的「清空数据」按钮用，必须二次确认）
```

约定：

- 元数据（`items`）放 **localStorage**（体积小、同步读取快）；照片放 **IndexedDB**（放得下大 Blob）。
- `key` 格式 `p_` + 时间戳 + 4 位随机。记录里只存 `key`，**不存 base64**。
- 照片压缩规则见 4.1 末尾：长边 ≤ 1600px，`image/webp` 质量 0.82，另存一张 320px 缩略图。
- 导入时校验 `format === 'hust-3d-album-backup'`，不匹配就拒绝并提示。

---

## 5. 场景 ↔ 界面 接口：`src/bridge/`

A 实现场景侧，C 调用。**签名已定，两边都按这个写，不要各自发明。**
C 在 A 完成之前可以用 `createNoopBridge()` 先跑界面。

```js
import { createBridge, createNoopBridge } from './bridge/index.js';

const bridge = createBridge({ container, campus, store });   // A 实现
// 或
const bridge = createNoopBridge();                           // C 先用着

await bridge.ready;                    // Promise，场景和标签都就绪后 resolve

// —— 相机 ——
bridge.flyTo({ type: 'building', id: 'b001' });   // 飞到某栋楼
bridge.flyTo({ type: 'point', x: 10, z: -20 });   // 飞到某个地面点
bridge.setViewMode('3d' | 'top');                  // 3D 漫游 / 俯视地图
bridge.resetView();                                // 回到全景
bridge.zoomBy(+1 | -1);                            // 缩放按钮用
bridge.getView();                                  // -> { mode, azimuth, polar, distance, target:{x,z} }
bridge.setView({ azimuth, polar, distance, target }); // 指北针等需要时用

// —— 高亮与筛选 ——
bridge.highlight('b001' | null);        // 高亮一栋楼（搜索结果、详情打开时）
bridge.setCategoryFilter('dorm' | null); // 只显示某分类的标签

// —— 标签（给 C 渲染 HTML 标签和卡片）——
bridge.getLabels();                     // -> [{ id, name, category, screenX, screenY, visible, distance, behind }]
bridge.on('camera', (view) => {});      // 相机变化（已节流，约 60ms 一次），C 据此更新标签位置

// —— 选点 ——
bridge.setPickMode(true | false);       // true 时点击场景会发 pick 事件而不是别的
bridge.on('pick', (target) => {});      // target 同 4.1 的 target 结构
bridge.pickAt(clientX, clientY);        // 主动拾取，返回 target 或 null

// —— 纠错模式（B 的 Day 4 交付物，A 配合）——
bridge.setEditMode(true | false);
bridge.on('editSelect', (building) => {});      // 选中一栋楼，building 为完整对象
bridge.updateBuilding('b001', { name, category, levels, height, roof });  // 改属性
bridge.moveBuilding('b001', { dx, dz });        // 平移
bridge.exportCampus();                          // -> 当前 campus 对象（含所有修改）
bridge.importCampus(campus);

// —— 回忆 ——
bridge.addMemoryAnchor(memory);        // 在 target 位置放一个锚点（钉子）
bridge.removeMemoryAnchor(memoryId);
bridge.setMemories(items);             // 一次性同步全部锚点

// —— 氛围 ——
bridge.setSeason('summer' | 'autumn' | 'dusk' | 'night');
```

**事件汇总**：`ready`、`camera`、`pick`、`editSelect`、`select`（普通点击选中）。

**约定**：所有方法**同步返回**（`ready` 除外）；出错统一 `console.warn` 不抛异常，
避免一个人写崩导致整个页面白屏。

---

## 6. Git 协作流程

### 6.1 分支

- `main`：**每天必须能跑**。谁合进去的东西挂了，谁当天修好。
- 每人一个长期分支前缀，各自在里面开小分支：
  - A：`scene/xxx`
  - B：`data/xxx`
  - C：`ui/xxx`
- 合并方式：**自己提 PR，自己合**（三人小团队不搞互相审批，浪费不起时间），
  但合之前必须本地 `npm run build` 通过。

### 6.2 每天节奏

| 时间 | 做什么 |
|---|---|
| 上午前 15 分钟 | 站会：昨天做完什么 / 今天做什么 / 卡在哪 |
| 全天 | 各自推进，**每完成一个小功能就 push 一次** |
| 下班前 30 分钟 | 合并到 `main` + 三人一起打开 `main` 看一遍 |

**铁律：每天都要有一个能打开的页面。** 哪怕功能不全。问题当天暴露，不要攒到 Day 5。

### 6.3 避免冲突的具体做法

1. **各改各的目录**（见第 1 节）。
2. **不要格式化别人的文件。** 不要跑全局 prettier / eslint --fix。
3. **`data/campus/buildings/*.json` 只有 B 写。** 其他人要改楼，走补丁流程：
   在纠错模式里改 → 导出 → 存成 `data/campus/patches/<你的GitHub用户名>.json` → 提交。
   B 用 `node scripts/apply-patches.mjs` 合并。**这样永远不会出现 JSON 合并冲突。**

   ```bash
   node scripts/apply-patches.mjs            # 预览要改什么（dry-run，不写文件）
   node scripts/apply-patches.mjs --apply    # 真正写入 buildings/*.json
   node scripts/apply-patches.mjs --apply --clean   # 写入后顺手删掉已合并的补丁
   ```

   脚本已随契约一起提供并测试过：支持改属性、平移、新增（自动分配 `b###` id）、删除。
   预览输出满意了再 `--apply`，然后 `git add` + commit。
4. **`package.json` 谁要加依赖，先在群里说一句**，避免两个人同时装不同版本的 three。

### 6.4 补丁文件格式

`data/campus/patches/<github用户名>.json`：

```json
{
  "author": "your-github-name",
  "updatedAt": "2026-12-10T10:00:00+08:00",
  "buildings": {
    "b001": { "name": "图书馆", "category": "library", "levels": 6, "height": null, "roof": "flat", "note": "补了层数" }
  },
  "moves": {
    "b002": { "dx": 4, "dz": -3 }
  },
  "newBuildings": [],
  "delete": []
}
```

`buildings` 里只写**要改的字段**（浅合并）；`moves` 是平移量（米）；
`newBuildings` 是完整的新楼对象（`id` 由 B 分配，导出时先留空字符串）。

---

## 7. 每日验收标准

| Day | `main` 上应该能看到什么 |
|---|---|
| **1** | 能跑的 Vite 骨架；一个带十几栋假楼的场景，画风调到位（色板 / 光 / 雾 / 标签）；UI 骨架（搜索框、工具条）摆好位置 |
| **2** | 楼体生成器支持所有 `roof` 类型；主校区楼铺了一半；搜索 + 分类筛选 + 飞行定位可用 |
| **3** | **首次联调**：真数据 + 真界面；能点地点落钉、传照片、写日记、保存后长出卡片 |
| **4** | 全校区楼铺满；纠错模式可用；日记详情页；备份导出 / 导入 |
| **5** | 上午：换电脑 / 清缓存 / 断网各跑一遍；下午：彩排 + 修 bug |

---

## 8. 卡住了怎么办

- **A 的场景还没好，C 的界面没东西可接** → C 用 `createNoopBridge()` 跑，等 A。
- **B 的数据还没好，A 没楼可渲染** → A 用 `data/campus/buildings/*.json` 里的占位数据（已提供），
  先把生成器写完，数据到了自动生效。
- **任何一人卡住超过 1 小时** → 群里喊一声，别硬扛。五天没有硬扛的余地。
- **发现契约有问题** → 立刻改这个文件 + 群里通知，不要私下绕过。
