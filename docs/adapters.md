# 适配器、XML 与胶水层指南

架构四方：Example/业务层 → NDUI 核心库（`@ndui/markup` + `@ndui/core` + providers）→ 胶水层（`@ndui/glue`，render + 输入消息 + 回调上报）。核心只依赖接口；平台相关能力都在胶水层与适配器里。

## 1. LayoutProvider

```ts
interface LayoutProvider {
  readonly name?: string;
  computeLayout(root: LayoutNode, viewport: Size, measure: TextMeasurer): LayoutResult;
}
```

- 输入 `LayoutNode`：已过滤 `visible:false` 与 `display:none` 子树，样式已合并主题 / 状态。
- 输出 `LayoutResult.rects`：按节点 `id` 索引的**绝对矩形** `{ x, y, width, height }`。
- 容器坐标系与盒模型：全库 `border-box`（`width`/`height` 含 padding）。
- 文本尺寸只能通过 `measure(text, style, maxWidth?)` 获取。

### 纯 JS Provider（默认）

`@ndui/layout-flex` 无任何运行时依赖与 WASM，适合小游戏和 Node 测试。布局语义：

- 默认 `display:flex`、`flexDirection:row`、`alignItems:stretch`、`justifyContent:flex-start`、`alignContent:flex-start`、`flexShrink:1`。
- Flex 分配遵循 CSS 思路：以 flex base size 计算初始 free space，按 grow / shrink 权重分配，命中 min/max 的项冻结后重算。
- `display:block` 纵向堆叠并默认拉伸宽度；`display:grid` 抛错提示改用 Taffy。
- 绝对定位 `left/right/top/bottom` 相对父节点 border-box，`left+right` 或 `top+bottom` 同时给定且无显式尺寸时可拉伸。

### Taffy Provider（可选）

```ts
import * as taffy from '@taffyjs/wasm'; // 或 @taffyjs/node、小游戏加载器
import { createTaffyLayoutProvider } from '@ndui/layout-taffy';

const provider = createTaffyLayoutProvider(taffy);
```

适配器做了以下映射与处理：

- 显式写入 `boxSizing: BorderBox`、默认 flex 属性与 `alignContent: flex-start`，与 JS Provider 默认值一致。
- `gap: { width: columnGap, height: rowGap }`、`padding/margin` 四边、`size/minSize/maxSize/inset`、`Dimension.Percent`。
- 文本叶节点通过 `setMeasure` 注入 `TextMeasurer`；回调把 `knownDimensions` / 定值 `availableSpace` 作为 `maxWidth`。
- 调用 `tree.disableRounding()` 保持浮点布局与 JS Provider 对齐。
- 结果按父偏移累加为绝对矩形。

WASM 加载方式由调用方决定：

| 环境 | 加载方式 |
|---|---|
| H5（Vite 等 bundler） | `import('@taffyjs/wasm')`，自带内联 WASM，无需额外 fetch |
| Node 测试 / 服务端 | `@taffyjs/wasm`（线程无关）或 `@taffyjs/node` |
| 微信小游戏 | 自行构建 / 部署 Taffy WASM 产物，`WXWebAssembly.instantiate(path, imports)`，把导出对象传给 `createTaffyLayoutProvider` |
| 抖音小游戏 | `TTWebAssembly.instantiate(path, imports)`；iOS 准备无 SIMD 产物 |

注意：小游戏侧需把手动加载的 WASM 导出整理成包含 `TaffyTree`、`Display`、`BoxSizing` 等字段的运行时对象（与 `@taffyjs/wasm` 包形状一致）。如果不使用 Taffy，无需任何 WASM 配置。

## 2. RenderBackend

```ts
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
```

实现要点：

- `pushClip` 必须与当前裁剪矩形求交；命中检测在 Core 内使用同一裁剪规则。
- `drawQuad` 的 `color.a` 与 `opacity` 相乘；纹理默认 UV 为 `[0,0,1,1]`，`uv` 为 `[u0,v0,u1,v1]`。
- `drawNineSlice.border` 为四边内缩（纹理像素 / 逻辑像素，1x 素材）；可用单 Quad 片元着色器或拆 9 Quad。
- `drawText`：`x/y/width/height` 是内容矩形（已去掉 padding）；`align` 与 `verticalAlign` 决定定位；字体样式在 `style`，颜色在 `color`。
- 纹理句柄由后端自定义（不透明对象），Core 只原样传回。

### 现有实现

- **`@ndui/render-webgl`**：GLSL ES 1.00 单程序，顶点属性 20 floats（pos/color/local/size/border/uvRect/texSize）。按当前纹理批处理相邻 Quad，裁剪用 `gl.scissor`，裁剪切换前 flush；文本经 `@ndui/text-canvas` 栅格化后作为带白字纹理的 Quad 绘制。提供 `drawCalls` / `quadCount` 统计。
- **`@ndui/render-claygl`**：同一套 Shader 与顶点数据布局，通过 ClayGL `Renderer.renderPass([mesh], null)` 提交；每次 flush 更新动态 `Geometry` 属性与 `Material` 的 `uViewport` / `uTex` uniform，`Texture2D` 设置 `flipY=false` 与本库 UV 约定一致。ClayGL 仅打包了用到的 6 个模块（约 130 KB min / 38 KB gzip），来源见 `packages/render-claygl/vendor/README.md`。

## 3. InputBackend

```ts
interface InputBackend {
  onPointer(callback: (event: NormalizedPointerEvent) => void): () => void;
}
```

- `@ndui/input-dom`：优先 Pointer Events，降级 Mouse + Touch；通过 canvas `getBoundingClientRect()` 与 `getViewport()` 把客户端坐标映射到 UI 逻辑坐标；默认 `touch-action: none`。
- `@ndui/input-minigame`：接收 `platform`（`wx` 或 `tt`）的 `onTouchStart/Move/End/Cancel`，把 `changedTouches` 转成归一化事件；坐标换算可用 `coordinateScale`、`canvasWidth/Height + getViewport` 或自定义 `mapPoint`。

## 4. TextMeasurer 与小游戏文本

- 核心定义接口；`@ndui/layout-flex` / `@ndui/layout-taffy` 只在布局时调用。
- `@ndui/text-canvas` 的 `CanvasTextMeasurer` / `CanvasTextRasterizer` 默认使用 `document.createElement('canvas')`；小游戏环境传入 `createCanvas: () => wx.createCanvas()`（或 `tt.createCanvas`）即可复用。
- `CanvasTextRasterizer` 以白字栅格化（`scale` 默认 2），后端用顶点颜色着色，缓存 key 包含文本与字体度量相关字段。

## 5. 小游戏迁移清单

1. 打包 `@ndui/markup`、`@ndui/core`、`@ndui/layout-flex`、`@ndui/glue`、`@ndui/render-webgl`、`@ndui/input-minigame`、`@ndui/text-canvas` 到小游戏代码。
2. 胶水层用 `createMinigameGlue({ platform, createCanvas: () => wx.createCanvas(), screenWidth, screenHeight, dpr })` 创建（内部组合 `WebGLRenderBackend` + `CanvasTextRasterizer(createCanvas)` + `createMinigameInputBackend`）。
3. Example 里实例化 `createUI({ glue, layout: createFlexLayoutProvider(), width, height, dpr })`，通过 `glue.onCallback` 注册业务回调。
4. 调 `await ndui.load(xmlLocation, { readText })`：`readText` 用于无 `fetch` 平台返回打包好的 XML 文本（只提供文本数据，解析/布局由 NDUI 完成）。
5. 帧循环调用 `ndui.render({ time })`；渲染动作经胶水层落到 WebGL/ClayGL 后端。
6. 可选：如需 Taffy + WASM，按上文加载运行时并在 `createUI` 里替换 `layout`；否则保持 JS Provider。

示例源码：`examples/minigame-demo.js`、`examples/shared/minigame.xml`、`examples/weapp/game.js`、`examples/douyin/game.js`。

## 6. 素材与 XML 流水线

1. 在 `examples/shared/svg/` 编辑 / 新增 SVG（文件名即导出 PNG 名）。
2. 运行 `npm run assets`（需要系统安装 `rsvg-convert`，来自 librsvg）。
3. 生成到 `examples/shared/public/assets/*.png`，Vite `publicDir` 将其暴露为 `/assets/*.png`（构建时复制到输出根目录）。
4. 界面数据在 `examples/shared/public/*.xml`（home / levels / hud / leaderboard / shop / victory / defeat / community）：XML 里的 `src="assets/..."` 相对 XML 位置解析，由 `NDUI.load` 调用胶水层 `loadTexture(url)` → `RenderBackend.createTexture` 得到纹理句柄。Example 只需传 `/home.xml` 等位置。
