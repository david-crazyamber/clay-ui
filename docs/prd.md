对，**可以**。更准确地说：这套独立 UI 库可以以 **Taffy 作为默认布局 Provider、ClayGL 作为默认 WebGL 渲染适配器**，在纯 H5 + Canvas/WebGL 环境里完成第一轮验证；但开源库的架构应把 Taffy、ClayGL 都做成**可替换的 Provider/Adapter**，而不是写死在 UI 核心里。这样 H5 验证通过后，微信/抖音小游戏只需要换 Input Adapter 和 WASM 加载方式，UI 核心不动。

下面是一份可直接作为开源项目起点的 PRD。

---

# NDUI 通用无 DOM UI 体系 PRD

**版本**：v0.1 Draft  
**日期**：2026-12-17  
**项目名**：NDUI（占位名，开源前需做名称与商标冲突检查，避免与现有 “Clay UI” 混淆）  
**定位**：平台无关、无 DOM 依赖、可注入布局/渲染/输入后端的声明式 UI 核心库  
**默认参考实现**：Taffy Layout + ClayGL WebGL Adapter  
**开源许可证建议**：MIT 或 Apache-2.0，发布前确定

---

## 1. 背景与问题

大量 WebGL、Canvas、小游戏、嵌入式可视化环境没有完整 DOM/CSS/事件体系，但开发者仍需要：

- 用声明式方式描述 UI 布局；
- 使用 Flexbox/Grid 一类成熟布局算法；
- 在 WebGL 上渲染九宫格、图片、文本、裁剪区域；
- 处理触摸/鼠标命中检测、事件冒泡；
- 同一套 UI 逻辑复用于 H5、微信小游戏、抖音小游戏、Cocos、原生 WebGL 等不同后端。

现有方案要么绑定完整游戏引擎，包体大；要么绑定 DOM，无法进入无 DOM 环境；要么只提供布局或只提供渲染，缺少可组合的 UI 核心。

NDUI 的目标是填补这一层：**一个不依赖 DOM、不绑定渲染 API、可独立测试的 UI 核心，加上可注入的布局、渲染、输入适配器。**

---

## 2. 产品定位

**一句话**：NDUI 是一个“UI 核心 + 可注入后端”的通用库，让开发者用类似 CSS Flexbox/Grid 的声明式方式构建 UI，但渲染、输入、文本测量都由适配器接入具体平台。

**不是**：游戏引擎、3D 渲染库、完整 CSS 实现、DOM 兼容层、富文本编辑器、动画时间线系统。

**是**：无 DOM 环境下的 UI 布局、渲染命令生成、命中检测与事件分发基础设施。

---

## 3. 目标与非目标

### 3.1 目标

1. 提供平台无关的 UI 节点树、样式模型、布局计算、渲染命令生成、事件系统。
2. 默认支持 Taffy 作为布局 Provider，支持 Flexbox、Grid、Block 布局能力。
3. 默认提供 ClayGL WebGL Adapter 作为 H5 验证后端，同时提供原生 WebGL Adapter 接口。
4. 支持九宫格、图片、文本、裁剪、层级、透明度、命中检测、事件冒泡。
5. UI 核心不出现 `window`、`document`、`gl.`、`WebGLTexture` 等平台/渲染 API。
6. 可在 H5 纯 Canvas/WebGL 环境完成自动化验证。
7. 可迁移到微信小游戏、抖音小游戏等无 DOM 环境。
8. 开源发布，提供示例、API 文档、贡献指南和测试套件。

### 3.2 非目标

- 不实现完整浏览器 CSS 级联、选择器、伪类、动画系统。
- 不提供游戏逻辑、3D 场景、物理、音频、资源热更。
- 不承诺 DOM 兼容 API。
- v1 不包含富文本编辑、虚拟列表、无障碍树、复杂滚动惯性。
- 不强制绑定 Taffy 或 ClayGL；二者是默认参考实现。

---

## 4. 目标用户与使用场景

- 需要在小游戏/WebGL 环境构建 HUD、面板、按钮、列表的开发者。
- 需要在无 DOM 的嵌入式 WebGL 应用中构建工具面板、仪表盘、可视化控件的开发者。
- 希望一套 UI 逻辑多端复用、但不想引入完整游戏引擎的团队。
- 希望替换布局算法或渲染后端的框架作者。

典型场景：九宫格按钮、嵌套 Flex 面板、带裁剪的滚动区域、文本标签、点击/触摸事件、主题换肤、多后端渲染一致性验证。

---

## 5. 核心设计原则

1. **UI 核心平台无关**：核心代码不允许直接引用 DOM、WebGL、小游戏全局对象。
2. **布局/渲染/输入三端可注入**：LayoutProvider、RenderBackend、InputBackend 均为接口。
3. **资源句柄抽象**：UI 核心持有不透明 `TextureHandle`，不持有 `WebGLTexture`。
4. **渲染命令化**：核心产出绘制命令，后端负责翻译为 GL 调用。
5. **文本测量可注入**：布局依赖 `TextMeasurer`，字体渲染由后端负责。
6. **H5 优先验证**：先用 H5 + ClayGL Adapter 跑通，再适配小游戏。
7. **包体可计量**：核心、布局适配器、渲染适配器分别计量，CI 记录。

---

## 6. 系统架构

```
┌─────────────────────────────────────────────┐
│                NDUI Core                    │
│  Node Tree / Style / State / Theme          │
│  Layout Orchestration / Render Commands     │
│  Hit Test / Event Dispatch / Clip Stack     │
│  Text Measure Contract / Resource Handles   │
└───────────────┬───────────────┬─────────────┘
                │               │
        ┌───────▼──────┐  ┌─────▼────────┐
        │ LayoutProvider│  │ InputBackend │
        │  Taffy Adapter│  │ DOM / 小游戏  │
        └───────┬──────┘  └─────┬────────┘
                │               │
        ┌───────▼────────────────▼────────┐
        │        RenderBackend            │
        │  ClayGL / 原生 WebGL / Cocos    │
        └─────────────────────────────────┘
```

**依赖方向**：Core 只依赖接口；Adapter 依赖 Core 的接口类型和具体平台 API。Core 不反向依赖 Adapter。

---

## 7. 核心模块与职责

### 7.1 Core

- UI 节点树：父子关系、z 序、可见性、裁剪继承。
- 样式模型：尺寸、padding、margin、flex/grid 属性、背景、九宫格边距、文本样式、透明度。
- 布局编排：调用 `LayoutProvider.computeLayout`，把结果写回节点。
- 渲染命令生成：按层级生成 `drawQuad`、`drawNineSlice`、`drawText`、`pushClip/popClip`。
- 命中检测：基于布局后的矩形，按 z 序从顶到底检测。
- 事件分发：capture/target/bubble，支持 `stopPropagation`、pointer capture。
- 生命周期：mount/unmount、脏标记、布局/渲染失效。
- 主题与状态：normal/hover/pressed/disabled 等状态映射到样式。

### 7.2 LayoutProvider

- 默认实现：Taffy Adapter。
- 输入：节点树样式、视口尺寸、`TextMeasurer`。
- 输出：每个节点的 `{x, y, width, height}`。
- 支持 Flexbox、Grid、Block；v1 至少 Flexbox + Block，Grid 作为 Taffy 能力透出。
- Taffy 不负责文本测量，必须由 Core 注入 `measureText` 回调。

### 7.3 RenderBackend

必须覆盖：`beginFrame`、`endFrame`、`drawQuad`、`drawNineSlice`、`drawText`、`pushClip`、`popClip`、`createTexture`、`destroyTexture`、`setViewport`、`flush`。

九宫格实现由后端决定：单 Quad 片段着色器 UV 映射，或 9 个 Quad 拆分。默认 WebGL Adapter 推荐单 Quad 方案以降低顶点数。

### 7.4 InputBackend

把平台事件归一化为：

```ts
interface NormalizedPointerEvent {
  type: 'down' | 'move' | 'up' | 'cancel';
  x: number;
  y: number;
  pointerId: number;
  button?: number;
  timeStamp: number;
}
```

坐标归一化在 Adapter 完成：物理像素 → DPR → UI 逻辑坐标。Core 只认统一逻辑坐标。

### 7.5 TextMeasurer 与文本渲染

- `TextMeasurer.measure(text, style, maxWidth?) -> { width, height, lines }`。
- 字体度量由后端/字体资源提供；Core 只用于布局。
- 文本绘制走 `RenderBackend.drawText`，支持位图字体/图集字形；v1 不强求富文本。

### 7.6 ResourceProvider

- 纹理、字体、图集通过不透明句柄管理。
- 支持异步加载状态：loading/ready/error。
- Core 不持有 GL 对象。

---

## 8. 公共 API 契约草案

```ts
interface LayoutProvider {
  computeLayout(root: LayoutNode, viewport: Size, measure: TextMeasurer): LayoutResult;
}

interface RenderBackend {
  beginFrame(frame: FrameInfo): void;
  endFrame(): void;
  drawQuad(cmd: QuadCommand): void;
  drawNineSlice(cmd: NineSliceCommand): void;
  drawText(cmd: TextCommand): void;
  pushClip(rect: Rect): void;
  popClip(): void;
  createTexture(source: TextureSource): TextureHandle;
  destroyTexture(handle: TextureHandle): void;
  setViewport(viewport: Viewport): void;
  flush(): void;
}

interface InputBackend {
  onPointer(callback: (e: NormalizedPointerEvent) => void): () => void;
}

interface TextMeasurer {
  measure(text: string, style: TextStyle, maxWidth?: number): TextMetrics;
}

interface UINode {
  id: string;
  style: Style;
  texture?: TextureHandle;
  nineSlice?: NineSliceInsets;
  text?: string;
  onTap?: (e: UIEvent) => void;
  children?: UINode[];
}
```

**纪律**：Core 不出现 `gl.`、`WebGLTexture`、`document`、`window`、`wx.`、`tt.`。CI 加 lint 规则检查。

---

## 9. 布局需求

- 支持 Flexbox 常用属性：direction、wrap、justify、align、grow、shrink、basis、gap、padding、margin。
- 支持 Block 布局；Grid 作为 Taffy 能力可选透出。
- 支持百分比、固定像素、`auto`、`min/max`。
- 支持文本节点测量回调。
- 支持视口变化重新布局。
- 布局结果必须可序列化，便于快照测试。

---

## 10. 渲染需求

- 四边形：位置、尺寸、纹理、UV、颜色、透明度。
- 九宫格：边距参数、纹理、目标矩形；后端可选择着色器 UV 或 9 Quad。
- 文本：文本、字体句柄、对齐、颜色、裁剪；由后端绘制。
- 裁剪：`pushClip/popClip`，后端用 scissor 或着色器实现；命中检测也遵守裁剪。
- 层级：渲染顺序与命中顺序使用同一 z 序。
- 批处理：v1 允许后端合并同纹理 Quad；不强制。
- 透明度/混合模式：v1 支持 alpha blending，复杂混合后续。

---

## 11. 输入与事件需求

- 支持 down/move/up/cancel，鼠标与触摸统一。
- 命中检测：屏幕空间矩形，从顶层向下；考虑裁剪区域。
- 事件阶段：capture → target → bubble；支持 `stopPropagation`。
- 支持 pointer capture，用于拖拽类交互。
- 未命中 UI 时事件可放行给 3D/宿主逻辑。
- 桌面端可选 hover；小游戏端可禁用。
- v1 不强制双击、长按、滚轮、惯性滚动，但接口留扩展点。

---

## 12. 平台适配需求

### 12.1 H5 验证后端

- 纯 Canvas + WebGL，不使用 DOM UI。
- 默认 `ClayGLRenderBackend`；同时提供 `NativeWebGLRenderBackend` 作为对照。
- `DOMInputBackend` 监听 canvas 的 pointer/touch 事件。
- Taffy WASM 通过 `fetch` + `WebAssembly.instantiate` 加载。
- 示例包含：嵌套 Flex 面板、九宫格按钮、文本标签、裁剪区域、点击事件、主题切换。

### 12.2 微信小游戏

- `wx.createCanvas()` 获取 canvas 与 WebGL context。
- Input 使用 `wx.onTouchStart/Move/End` 归一化。
- Taffy WASM 通过 `WXWebAssembly.instantiate(path, imports)` 加载，不能依赖 `fetch`。
- 注意 Worker 中 `.wasm` 放置位置限制。

### 12.3 抖音小游戏

- `tt.createCanvas()` 获取 canvas 与 WebGL context。
- Input 使用 `tt.onTouchStart/Move/End`。
- Taffy WASM 通过 `TTWebAssembly.instantiate(path, imports)`。
- 抖音 iOS 可能存在 SIMD 限制，准备无 SIMD WASM 降级产物。

### 12.4 其他后端

Cocos Creator、原生 WebGL、自定义渲染器通过实现 `RenderBackend` 接入；不要求 Core 改动。

---

## 13. 包体与性能目标

初始预算，CI 记录基线，不承诺所有设备：

- `@ndui/core`：≤ 30 KB gzip。
- `@ndui/layout-taffy` 适配器：≤ 10 KB gzip，不含 Taffy WASM。
- `@ndui/render-webgl`：≤ 15 KB gzip。
- `@ndui/render-claygl`：≤ 10 KB gzip。
- Taffy WASM 单独计量，提供 SIMD/无 SIMD 构建说明。
- H5 示例 1000 节点布局与渲染基准记录；目标交互帧率不低于 50fps（桌面中端设备，具体以基准为准）。
- 单帧 draw call 可通过批处理优化，v1 不设硬性上限但需记录。

---

## 14. 测试与验证

1. **Core 单测**：节点树、样式、脏标记、事件冒泡、命中检测、裁剪命中。
2. **Mock RenderBackend**：记录绘制命令数组，断言布局与命令顺序，不跑 GL。
3. **布局快照测试**：Taffy 输出矩形序列化快照。
4. **H5 视觉验证**：Playwright 截图对比九宫格、文本、裁剪、嵌套布局。
5. **输入集成测试**：模拟 pointer 事件验证点击、冒泡、capture、裁剪外不可点。
6. **后端一致性测试**：ClayGL 与原生 WebGL 后端渲染命令一致。
7. **小游戏冒烟测试**：微信/抖音至少各一个示例跑通布局、渲染、点击。
8. **包体 CI**：各包 gzip 大小记录并设阈值。
9. **静态检查**：禁止 Core 引用 DOM/GL/平台全局对象。

---

## 15. 里程碑

- **M0 规格与骨架**：接口契约、monorepo、Mock Backend、Core 单测。
- **M1 布局闭环**：Taffy Adapter + 文本测量回调 + 布局快照。
- **M2 H5 渲染闭环**：ClayGL Adapter、Quad、九宫格、裁剪、层级。
- **M3 输入与事件**：DOM Input、命中检测、冒泡、pointer capture。
- **M4 文本与主题**：位图字体/图集、TextMeasurer、状态与主题。
- **M5 小游戏适配**：微信/抖音 Input + WASM 加载 + 冒烟示例。
- **M6 开源发布**：文档、示例、贡献指南、许可证、CI、版本策略。

---

## 16. 开源治理

建议仓库结构：

```
ndui/
  packages/
    core/
    layout-taffy/
    render-webgl/
    render-claygl/
    input-dom/
    input-minigame/
  examples/
    h5-claygl/
    h5-webgl/
    weapp/
    douyin/
  tests/
  docs/
```

- 许可证：MIT 或 Apache-2.0。
- 贡献指南：接口变更需 RFC；Core 禁止平台 API 的 CI 规则。
- 版本策略：Core 语义化版本；Adapter 可独立版本。
- 文档：快速开始、架构、接口、适配器编写指南、小游戏迁移指南。
- 发布前检查名称、商标、现有 “Clay UI” 同名冲突。

---

## 17. 风险与缓解

| 风险 | 缓解 |
|---|---|
| Taffy WASM 在小游戏加载方式不同 | 抽象 LayoutProvider；提供 WX/TT 加载适配器；准备无 SIMD 构建 |
| ClayGL 维护状态或 API 变化 | ClayGL 仅作为 Adapter，不进入 Core；提供原生 WebGL Adapter |
| 文本测量与跨端字体差异 | 注入 TextMeasurer；位图字体/图集；H5 与小程序分别校准 |
| DPR 与坐标换算错误 | 输入 Adapter 统一归一化；提供坐标测试用例 |
| 裁剪与命中不一致 | 渲染命令与命中检测共用同一 clip 栈数据 |
| 包体膨胀 | 分包计量；Core 零平台依赖；Adapter 可选 |
| 开源命名冲突 | 发布前做名称检索，避免 “Clay UI” 冲突 |

---

## 18. 验收标准

- [ ] Core 代码无 `window/document/gl./WebGLTexture/wx./tt.` 直接引用。
- [ ] Mock Backend 可完成布局、渲染命令、命中检测单测。
- [ ] H5 示例仅用 Canvas/WebGL 渲染 UI，包含九宫格、文本、裁剪、嵌套 Flex、点击事件。
- [ ] ClayGL Adapter 与原生 WebGL Adapter 输出一致的绘制命令序列。
- [ ] 微信或抖音小游戏至少一个示例跑通布局、渲染、点击。
- [ ] Taffy WASM 在 H5 与小游戏加载路径均有文档和示例。
- [ ] 包体 CI 报告核心与各 Adapter gzip 大小。
- [ ] 开源仓库含 README、API 文档、示例、贡献指南、许可证。

---

## 19. 开放问题

1. 项目最终名称与包名。
2. Taffy Grid 是否 v1 暴露，还是仅 Flexbox + Block。
3. 文本 v1 是否只支持位图字体，还是同时支持 Canvas 2D 离屏生成。
4. 九宫格默认实现选单 Quad 着色器还是 9 Quad，是否由 Adapter 配置。
5. 滚动容器是否进入 v1，还是 v1.1。
6. 是否提供 Cocos Creator Adapter 作为官方适配器。
7. 开源许可证最终选择。

---

**结论**：这套 PRD 定义的是一个与游戏无关的通用无 DOM UI 体系。H5 阶段用 **Taffy + ClayGL** 作为默认参考实现完全可行，也是最快的验证路径；但开源库的 Core 必须保持平台无关，Taffy 和 ClayGL 都放在可替换的 Provider/Adapter 层。这样 H5 验证通过后，微信/抖音小游戏只需要补 Input Adapter 和 WASM 加载适配，UI 核心和布局/渲染契约可以原样复用。
