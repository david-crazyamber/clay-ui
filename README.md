# NDUI

平台无关、无 DOM 依赖的声明式 UI 核心库：**XML 界面描述 + 核心库布局/命令/事件 + 可替换平台胶水层**。

- **默认布局不依赖 WebAssembly**：`@ndui/layout-flex` 是纯 JavaScript 实现的 Flexbox / Block 布局，可在浏览器、Node、小游戏直接运行。
- **Taffy 可选**：`@ndui/layout-taffy` 适配 TaffyJS 兼容运行时（`@taffyjs/wasm`、`@taffyjs/node` 或小游戏 WASM 加载器）。
- **XML 驱动界面**：`@ndui/markup` 自带纯 JS XML 解析器与 XML → `UINode` 映射，不依赖 `DOMParser`，H5 与小游戏行为一致。
- **胶水层只做平台适配**：`@ndui/glue` 提供渲染、输入消息归一化、纹理创建与回调上报；不解析 XML、不做布局、不含业务逻辑。
- **渲染后端可替换**：`@ndui/render-webgl` 与 `@ndui/render-claygl` 消费同一套绘制命令。

开发者使用指南（XML 语法/属性/样式/API/示例，单文件 HTML，可直接分发）：[`docs/user-guide.html`](docs/user-guide.html)。

架构图见 `docs/architecture.svg`（预览 `docs/architecture.png`），PRD 见 `docs/prd.md`，计划见 `docs/plan.md`。

## 架构与职责

```
Example / 业务层
  ├─ 知道 hud.xml 在哪里（路径 / URL），传给 NDUI.load
  ├─ 实例化 NDUI 核心库 + 平台胶水层
  ├─ 业务状态、点击回调（通过 glue.onCallback 接收）
  └─ 回调里用 ndui.setText / setStyle / setVisible / setSelected / setTexture 改界面

NDUI 核心库
  ├─ @ndui/markup：读取/解析 XML → UINode，解析纹理引用
  ├─ NDUI.load(location)：解析 → 布局计算 → 生成完整 UI 数据
  ├─ core：布局编排、渲染命令、裁剪、命中、事件分发、状态
  └─ LayoutProvider / TextMeasurer / Resource / TextureHandle

胶水层（@ndui/glue）
  ├─ render：WebGL / ClayGL 绘制到 canvas（含 createTexture / loadTexture）
  ├─ 输入：鼠标 / 键盘 / 触摸事件归一化
  └─ 回调：把按钮点击等回调消息上报给 Example
```

## 快速开始

```sh
npm install
npm run build
npm test
```

### XML 界面文件

`examples/shared/public/hud.xml` 是游戏 HUD 的完整界面数据（结构、样式、文字、纹理引用、动作名）。示例：

```xml
<screen id="root" style="flex-direction: column; padding: 14px; gap: 10px" src="assets/bg-forest.png">
  <panel id="player-panel" src="assets/hud-panel.png" nine-slice="16" style="width: 318px; padding: 10px">
    <image id="avatar" src="assets/hero.png" style="width: 56px; height: 56px" />
    <text id="player-name" role="title" style="font-size: 14px; font-weight: 800">ARIA</text>
  </panel>
  <button
    id="skill-fire"
    src="assets/skill-slot.png"
    hover-src="assets/skill-slot-hover.png"
    pressed-src="assets/skill-slot-pressed.png"
    style="width: 66px; height: 66px; align-items: center; justify-content: center"
    on-click="castSkill"
  >
    <image id="skill-fire-icon" src="assets/icon-fire.png" style="width: 34px; height: 34px" />
  </button>
</screen>
```

XML 约定：
- 任意标签映射为 `UINode`；`id` 可省略（解析器自动生成唯一 id），需要业务操作的节点写 `id`；`<text>` 使用标签内容或 `text` 属性作为文字。
- `style` 支持 CSS 风格声明（`flex-direction`、`padding`、`width: 50%`、`background-color: rgba(...)`）；样式属性也可写成同名属性（如 `flex-grow="1"`）。
- 字号预定义 12 级：`font="1"`..`"12"`（或 `style="font: 3"`）按 6px 一档，对应 6 / 12 / 18 / … / 72 px（第 N 级 = N×6px）；精确像素仍可用 `font-size: 14px`。
- 纹理：`src="..."`（相对 XML 位置解析为图片 URL）、`hover-src` / `pressed-src` / `selected-src` / `disabled-src`；`nine-slice="16"` 或 `"top right bottom left"`。
- 动作：`on-click="actionName"`、`on-pointer-down` / `move` / `up` / `cancel` 等；点击/指针回调由胶水层上报给 Example。
- 节点状态：`visible`、`disabled`、`selected`、`pointer-events="none"`。

### Example 使用方式（H5）

```ts
import { createUI } from '@ndui/core';
import { createFlexLayoutProvider } from '@ndui/layout-flex';
import { createH5Glue } from '@ndui/glue';

const canvas = document.querySelector('#stage') as HTMLCanvasElement;
const glue = createH5Glue({ canvas, renderer: 'webgl', clearColor: '#070d1b' });
const ndui = createUI({
  glue,
  layout: createFlexLayoutProvider(),
  width: window.innerWidth,
  height: window.innerHeight,
  dpr: Math.min(window.devicePixelRatio || 1, 2)
});

// 回调在 Example/业务层注册，由胶水层上报
glue.onCallback(({ action, event }) => {
  if (action === 'castSkill') {
    const skillId = event.currentTarget.id;
    ndui.setText('toast', `Cast ${skillId}!`);
    ndui.tween('boss-fill', { width: '52%' }, { duration: 240, easing: 'quadOut' });
    ndui.setVisible(`${skillId}-cd`, true);
  }
});

await ndui.load('/hud.xml');
requestAnimationFrame(function frame(time) {
  ndui.render({ time });
  requestAnimationFrame(frame);
});
```

### 字体级别与补间动画

- 字体级别：`FONT_SIZES = { 1: 6, 2: 12, 3: 18, …, 12: 72 }`（`@ndui/core` / `@ndui/markup` 导出，6px 一档共 12 级）。XML 写 `<text font="3">` 或 `style="font: 3"`；非法级别直接报错。
- 补间：`ndui.tween(id, props, options)` 对样式属性做补间，`render({ time })` 自动推进（`time` 为毫秒时间戳，默认 `Date.now()`），`ndui.stopTweens(id?)` 可停止指定节点或全部。
  - 可补间属性：`opacity`、`width`/`height`/`minWidth`/`minHeight`/`maxWidth`/`maxHeight`、`top`/`right`/`bottom`/`left`（数值或百分比）、`gap`/`rowGap`/`columnGap`、`flexGrow`、`backgroundColor`、`color`。
  - 选项：`duration`（默认 300ms）、`delay`、`easing`（`linear / quadIn / quadOut / quadInOut / cubicIn / cubicOut / cubicInOut / backOut / bounceOut / elasticOut` 或自定义函数，默认 `quadOut`）、`repeat`、`yoyo`、`loop`、`from`、`onUpdate`、`onComplete`。
  - 同一节点上重叠属性的旧补间会被新补间替换；`load()` / `destroy()` 会清空补间。

```ts
ndui.tween('boss-fill', { width: '52%' }, { duration: 240, easing: 'quadOut' });
ndui.tween('toast', { opacity: 1 }, { from: { opacity: 0 }, duration: 180, delay: 40 });
ndui.tween('skill-fire', { backgroundColor: '#ffffff' }, { from: { backgroundColor: '#000000' }, duration: 120 });
```

### 可选：使用 TaffyJS（WASM / Node）

```ts
import * as taffy from '@taffyjs/wasm';
import { createTaffyLayoutProvider } from '@ndui/layout-taffy';

const layout = createTaffyLayoutProvider(taffy);
// 传给 createUI({ layout, ... }) 或低层 createRawUI({ layout, ... })
```

## 示例

```sh
npm run build
npm run dev            # http://127.0.0.1:5173
npm run build:examples
```

- `examples/h5-webgl/` — 原生 WebGL 后端
- `examples/h5-claygl/` — ClayGL 后端（同一份 XML 与业务示例）
- `examples/shared/public/*.xml` — 各游戏界面数据：
  - `home.xml` — 游戏主页（开始游戏 / 排行榜 / 商店 / 游戏圈 / 赛季卡片）
  - `levels.xml` — 关卡选择（20 个关卡圆点、已通关 / 当前 / 未解锁 / 选中态、关卡详情与星级）
  - `hud.xml` — 战斗 HUD（角色 / Boss 血条、任务追踪裁剪滚动、技能冷却、快捷栏、主题切换、摇杆捕获、撤退）
  - `leaderboard.xml` — 排行榜
  - `shop.xml` — 商店（6 件商品、金币 / 月石、购买与已拥有状态）
  - `victory.xml` — 通关结算（星级、得分、用时、奖励、下一关）
  - `defeat.xml` — 失败结算（Boss 剩余生命、造成伤害、重试）
  - `community.xml` — 游戏圈（动态、话题、发布入口）
- `examples/shared/demo.ts` — 业务层（多界面状态机、战斗/关卡/商店业务、回调、界面更新，不含界面结构与 GL 调用）
- `examples/shared/public/assets/` — 由 `examples/shared/svg/*.svg` 经 `npm run assets`（`rsvg-convert`）生成的游戏风格 PNG（7 张场景背景、九宫格面板/菜单按钮/卡片、血条、关卡圆点、头像、角色与 Boss 立绘、技能/物品/功能图标、小地图、摇杆，共 74 张）
- `examples/weapp/`、`examples/douyin/` — 小游戏入口源码（使用 `createMinigameGlue` + `createUI` + XML）

H5 示例流程：主页 → 关卡选择（解锁/选择/开始）→ 战斗 HUD（技能冷却、快捷物品栏、任务追踪、主题切换、摇杆移动英雄、护盾格挡与 Boss 周期攻击）→ 通关结算（下一关）或失败结算（再试一次 / 关卡列表 / 主页）→ 商店购买、排行榜、游戏圈。

## 包结构

| 包 | 说明 | gzip 预算 |
|---|---|---|
| `@ndui/markup` | 纯 JS XML 解析器 + XML → UINode 映射 + 样式解析 | ≤ 8 KB |
| `@ndui/core` | NDUI 门面（load/render/节点 API）、节点树、布局编排、渲染命令、命中、事件、资源 | ≤ 30 KB |
| `@ndui/layout-flex` | 纯 JS Flexbox + Block 布局（默认，无 WASM） | ≤ 20 KB |
| `@ndui/layout-taffy` | TaffyJS 兼容运行时适配器 | ≤ 10 KB |
| `@ndui/text-canvas` | Canvas 文本测量与离屏栅格化（支持小游戏注入 `createCanvas`） | ≤ 10 KB |
| `@ndui/render-webgl` | 原生 WebGL 渲染后端（批量 Quad、单 Quad 九宫格、scissor 裁剪） | ≤ 15 KB |
| `@ndui/render-claygl` | ClayGL 渲染后端；ClayGL vendor 子集单独计量（约 38 KB gzip） | ≤ 10 KB |
| `@ndui/input-dom` | Pointer / Mouse / Touch 归一化与逻辑坐标映射 | ≤ 8 KB |
| `@ndui/input-minigame` | `wx` / `tt` 触摸事件归一化 | ≤ 8 KB |
| `@ndui/glue` | 平台胶水层：H5 / 小游戏渲染、输入、纹理加载、回调上报 | ≤ 10 KB |

包体数据来自 `npm run check`（`tools/size-report.mjs`）。

## 开发命令

```sh
npm run build            # 按依赖顺序编译全部包（tsc -> ESM + d.ts）
npm test                 # build + 边界检查 + 包体报告 + node:test
npm run assets           # SVG -> PNG（需要 rsvg-convert）
npm run check            # core 平台 API 边界检查 + 包体 gzip 报告
npm run build:examples   # 构建两个 H5 示例到 dist-examples/
npm run build:claygl     # 仅构建 ClayGL 示例到 dist-claygl/，并生成 dist-claygl/stats.html 包体分析
npm run preview:claygl   # 预览 ClayGL 构建（默认 4173 端口）
npm run publish:packages # 构建并按依赖顺序发布全部 @ndui/* 包（可加 -- --dry-run 预演）
```

ClayGL 专用构建会按包拆分 chunk（`ndui-core`、`ndui-markup`、`ndui-layout-flex`、`ndui-glue`、`ndui-input-dom`、`ndui-text-canvas`、`ndui-render-claygl`、`claygl-vendor`、`app-business`），不包含 WebGL 渲染后端；`rollup-plugin-visualizer` 生成交互式 treemap（支持 gzip / brotli 切换）。

## 关键约定

- 坐标：UI 逻辑坐标，左上原点；布局结果绝对矩形 `{ x, y, width, height }`，可序列化。
- 盒模型：`border-box`（`width` / `height` 含 padding）。
- 默认样式：`display: flex`、`flexDirection: row`、`alignItems: stretch`、`justifyContent: flex-start`、`alignContent: flex-start`、`flexShrink: 1`、`overflow: visible`。
- 纹理句柄不透明：XML 里的 `src` 由 `NDUI.load` 相对 XML 位置解析后调用 `glue.loadTexture(url)` → `RenderBackend.createTexture(source)`，核心只持有 `TextureHandle`。
- 状态叠加顺序：主题 → 节点样式 → `normal` → `selected` → `hover` → `pressed` → `disabled`。
- 九宫格 `nineSlice` 边距为纹理像素 / 逻辑像素（1x 素材）。
- 低层 `createRawUI({ root, layout, ... })` 仍可用于直接构造 `UINode` 的场景；XML 驱动推荐使用 `createUI`。

## 已知范围（v0.1）

- Grid 布局未在 JS Provider 中实现（`display: grid` 提示使用 `@ndui/layout-taffy`）。
- 小游戏示例提供源码、`createMinigameGlue` 与适配器单测，尚未在真机 / 开发者工具验证；H5 两个后端已做无头 Chrome 实机截图与交互验证。
- 文本仅支持 Canvas 2D 离屏栅格化（`@ndui/text-canvas`），不含富文本与字形图集打包。
- 无滚动惯性与虚拟列表；任务面板滚动通过绝对定位偏移演示。

## 许可证

NDUI 代码为 MIT；`@ndui/render-claygl` 内含的 ClayGL 源码为 BSD-2-Clause（Copyright (c) 2014, Yi Shen，https://github.com/pissang/claygl ），完整许可证与修改说明见 `THIRD_PARTY_LICENSES.md`、`packages/render-claygl/vendor/source/LICENSE` 和 `packages/render-claygl/vendor/NOTICE.md`。
