# NDUI 实施计划

依据 `docs/prd.md`，并补充一项硬性要求：**布局必须有不依赖 WebAssembly 的纯 JavaScript 路径**，Taffy 作为可选布局 Provider。

## 关键决策

| 议题 | 决策 |
|---|---|
| 包结构 | npm workspaces monorepo，`packages/*` 各自独立构建（TS → ESM + d.ts） |
| 默认布局 | `@ndui/layout-flex`：纯 JS Flexbox / Block 布局，零依赖、可在小游戏/Node 中直接运行 |
| 界面数据 | XML 文件（如 `examples/shared/public/hud.xml`）：`@ndui/markup` 纯 JS XML 解析 + XML → UINode；Example 只传位置，`NDUI.load` 负责读取/解析/布局/生成 UI 数据 |
| 胶水层 | `@ndui/glue`：只提供 render（WebGL/ClayGL/canvas）、输入消息归一化、纹理创建与回调上报；不解析 XML、不做布局、不含业务 |
| 可选布局 | `@ndui/layout-taffy`：适配 TaffyJS 兼容运行时（`@taffyjs/wasm` / `@taffyjs/node` 或自定义加载器），不写死在核心 |
| 渲染 | `@ndui/render-webgl`（原生 WebGL）与 `@ndui/render-claygl`（ClayGL 适配器，源码内置于 `packages/render-claygl/vendor/source/`（221 个文件），适配器直接引用源码模块，由打包器整体参与分析） |
| 文本 | 核心只定义 `TextMeasurer` 与 `drawText` 命令；`@ndui/text-canvas` 提供 Canvas 2D 测量与离屏栅格化，供两个 WebGL 后端复用，并支持小游戏注入 `createCanvas` |
| 输入 | `@ndui/input-dom`（Pointer/Touch + DPR 归一化）、`@ndui/input-minigame`（wx/tt 触摸归一化） |
| 坐标 | UI 逻辑坐标，左上原点；布局结果全部为绝对矩形，可序列化 |
| 盒模型 | 全库 `border-box`（width/height 含 padding） |
| 演示素材 | `examples/shared/svg/*.svg` 为源，`tools/build-assets.mjs` 调 `rsvg-convert` 生成 `examples/shared/public/assets/*.png`（游戏 HUD：场景背景 / 九宫格面板与按钮 / 血条 / 技能与物品图标 / 角色与 Boss / 小地图 / 摇杆） |
| 测试 | Node 内置 `node:test`，Mock Backend 验证命令序列、命中与事件、XML 解析与 NDUI 门面；无头 Chrome CDP 实机验证两个 H5 游戏 HUD 示例（技能冷却、物品栏、任务滚动、主题、摇杆拖拽） |

## 里程碑

### M0 骨架与计划 ✅
- [x] 计划文档、workspace、tsconfig、构建/检查脚本
- [x] Core 类型契约与边界检查脚本（`tools/check-boundaries.mjs`）

### M1 核心与纯 JS 布局 ✅
- [x] `@ndui/core`：节点树/样式/主题/状态、脏标记、布局编排、渲染命令、裁剪栈、命中检测、事件分发（capture/target/bubble、pointer capture）、资源缓存
- [x] `@ndui/layout-flex`：Flexbox（方向、换行、justify/align、grow/shrink/basis 含 CSS 式 min/max 冻结重分配、gap、百分比、absolute）+ Block + 文本测量
- [x] 布局快照与核心单测（26 项测试通过）

### M2 Taffy 可选适配 ✅
- [x] `@ndui/layout-taffy`：样式映射、度量回调、绝对矩形输出、禁用舍入保持浮点一致
- [x] 用 `@taffyjs/wasm` 验证与 JS 布局结果一致（嵌套、换行、grow/shrink/min/max 等 parity 用例）
- [x] 文档说明无 WASM 时使用 JS Provider

### M3 H5 渲染闭环 ✅
- [x] `@ndui/render-webgl`：批量 Quad、单 Quad 九宫格、文本纹理、scissor 裁剪、颜色/透明度
- [x] `@ndui/render-claygl`：基于 ClayGL `Renderer` + 自定义 2D Shader + 动态 Mesh
- [x] `@ndui/text-canvas`：Canvas 测量与文字栅格化（支持注入 `createCanvas`）
- [x] 两后端消费同一套绘制命令，H5 示例截图与交互结果一致

### M4 输入与示例 ✅（小游戏真机验证待补）
- [x] `@ndui/input-dom` / `@ndui/input-minigame`
- [x] SVG → PNG 素材流水线（游戏风格 HUD 素材）
- [x] `@ndui/markup`：纯 JS XML 解析器 + 样式解析 + XML → UINode 映射
- [x] `@ndui/core`：`NDUI` 门面（`load(xmlLocation)` 读取/解析/计算布局/生成 UI 数据）、`selected` 状态、XML 动作回调经胶水层上报
- [x] `@ndui/glue`：H5 / 小游戏胶水层（render + 输入消息 + 回调上报 + 纹理加载）
- [x] `examples/h5-claygl`、`examples/h5-webgl`：多界面游戏示例，全部由 `examples/shared/public/*.xml` 驱动 — 主页、关卡选择（20 个关卡圆点）、战斗 HUD、排行榜、商店、通关结算、失败结算、游戏圈；SVG 素材扩展到 7 张场景背景、菜单按钮/卡片/关卡圆点/头像/图标等
- [x] `examples/weapp`、`examples/douyin`：使用 `createMinigameGlue` + `createUI` + XML 的入口源码 —— 未在真机/模拟器验证

### M5 验证与发布准备 ✅
- [x] core 平台 API 边界检查、包体 gzip 报告（全部低于预算）
- [x] 无头 Chrome CDP 实机验证两个 H5 示例（点击、禁用、hover、主题、flex-grow、裁剪点击与滚动、拖拽 capture、无 console/runtime 错误）
- [x] README、`docs/api.md`、`docs/adapters.md`、CONTRIBUTING、LICENSE、THIRD_PARTY_LICENSES

## 验证记录

- `npm test`：build + 边界检查 + 包体检查 + 全部 node:test 用例通过（core、layout、input、markup/NDUI）。
- 无头 Chrome（CDP）：`h5-webgl` 与 `h5-claygl` 完整游戏流程脚本通过（主页 → 关卡选择/锁定拦截 → 战斗技能/物品/任务/主题 → 通关结算 → 下一关 → 撤退失败 → 关卡进度更新 → 商店购买/余额不足 → 排行榜分数更新 → 游戏圈动作），无运行时错误。
- 包体 gzip：markup / core / layout-flex / layout-taffy / text-canvas / render-webgl / render-claygl / input-dom / input-minigame / glue，具体数值见 `npm run check` 输出。

## 未能验证 / 后续

- 微信 / 抖音小游戏未在真机与开发者工具中运行（仅提供入口源码与输入适配器单测）。
- Grid 布局未暴露公开样式字段，JS Provider 明确提示改用 Taffy。
- 无滚动惯性 / 虚拟列表；示例中的裁剪滚动通过绝对定位偏移模拟。
