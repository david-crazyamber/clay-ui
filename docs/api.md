# NDUI API

Types are exported from `@ndui/core`. All coordinates are UI logical pixels with a top-left origin.

## Core

### `createUI(config)` / `new UI(config)`

```ts
interface UIConfig {
  root: UINode;
  layout: LayoutProvider;
  textMeasurer?: TextMeasurer; // defaults to heuristic measurer
  theme?: Theme;
  width?: number;
  height?: number;
  hover?: boolean; // default true
}
```

Methods:

| Method | Description |
|---|---|
| `layout()` | Runs the layout provider over the visible tree and writes absolute rects. |
| `render(backend, { force?, time? })` | Paints dirty tree via `RenderBackend`; returns `false` when clean. |
| `hitTest(x, y)` | Top-most hit node or `null`; respects zIndex, clipping and `pointerEvents`. |
| `handlePointerEvent(e)` | Processes a normalized pointer event; returns whether a UI target was hit. |
| `connectInput(input)` | Subscribes to an `InputBackend`; returns unsubscribe. |
| `resize(w, h, dpr?)` | Changes viewport, marks layout dirty. |
| `setTheme(theme)` | Replaces theme (role → style/appearance) and invalidates. |
| `setStyle(id, patch)` | Merges style patch; render-only keys avoid layout. |
| `setStates(id, states)` | Replaces state overrides. |
| `setRole(id, role?)` | Assigns theme role. |
| `setText(id, text)` | Updates text; invalidates layout + render. |
| `setTexture(id, texture, nineSlice?)` | Swaps texture; render-only. |
| `setVisible(id, visible)` | Show/hide subtree; invalidates layout. |
| `setDisabled(id, disabled)` | Toggles disabled state; suppresses click. |
| `setPointerCapture(pointerId, nodeId)` / `releasePointerCapture(pointerId)` | Routes pointer events to node. |
| `getNode(id)` / `getRect(id)` / `getState(id)` / `getResolvedStyle(id)` | Introspection. |
| `invalidate()` / `invalidateRender()` | Dirty flags. |
| `needsLayout` / `needsRender` / `width` / `height` | State getters. |

### `UINode`

```ts
interface UINode extends EventHandlers {
  id: string;                    // unique, required
  role?: string;                 // theme lookup key
  style?: Style;
  states?: Partial<Record<'normal'|'hover'|'pressed'|'disabled', AppearanceOverride>>;
  texture?: TextureHandle | null;
  nineSlice?: number | Insets;
  uv?: [number, number, number, number];
  text?: string;
  children?: UINode[];
  visible?: boolean;             // false removes from layout/render/hit
  disabled?: boolean;
  pointerEvents?: 'auto' | 'none';
  capture?: EventHandlers;       // invoked during capture phase
  onClick?: UIEventHandler;
  onTap?: UIEventHandler;        // called alongside onClick
  onPointerDown?: UIEventHandler;
  onPointerMove?: UIEventHandler;
  onPointerUp?: UIEventHandler;
  onPointerCancel?: UIEventHandler;
  onPointerEnter?: UIEventHandler;
  onPointerLeave?: UIEventHandler;
}
```

### `Style`

Layout: `display` (`flex` | `block` | `grid` | `none`), `position` (`relative` | `absolute`), `flexDirection`, `flexWrap`, `justifyContent`, `alignItems`, `alignSelf`, `alignContent`, `flexGrow`, `flexShrink`, `flexBasis`, `width`, `height`, `minWidth`, `minHeight`, `maxWidth`, `maxHeight`, `padding`, `margin`, `gap`, `rowGap`, `columnGap`, `top`, `right`, `bottom`, `left`, `zIndex`.

Visual: `overflow` (`visible` | `hidden`), `opacity`, `backgroundColor`.

Text: `color`, `fontFamily`, `fontSize`, `fontWeight`, `lineHeight` (multiplier, default 1.35), `textAlign`, `verticalAlign`.

- `Dimension = number | 'auto' | '<number>%'`.
- `EdgesInput = number | [vertical, horizontal] | [top, right, bottom, left] | {top,right,bottom,left}`.
- `ColorInput = '#rgb' | '#rgba' | '#rrggbb' | '#rrggbbaa' | 'rgb(...)' | 'rgba(...)' | RGBA tuple | basic named colors`.

### Events

- `NormalizedPointerEvent`: `{ type: 'down'|'move'|'up'|'cancel', x, y, pointerId, button?, timeStamp, pointerType? }`.
- Dispatch phases: capture (`capture` handlers root → target) → target → bubble (parent → root).
- `UIEvent`: `type`, `x`, `y`, `pointerId`, `button`, `timeStamp`, `target`, `currentTarget`, `phase`, `defaultPrevented`, `stopPropagation()`, `stopImmediatePropagation()`, `preventDefault()`.
- Click fires on `pointerup` when hit target is within the pressed node (unless disabled or pointer-captured drag).
- Hover applies to target and ancestors; touch pointers skip hover when `pointerType === 'touch'`.
- Pressed state applies to target and ancestors while the pointer is down.

### Layout contract

```ts
interface LayoutProvider {
  readonly name?: string;
  computeLayout(root: LayoutNode, viewport: Size, measure: TextMeasurer): LayoutResult;
}
interface LayoutResult { rects: Record<string, Rect>; } // absolute rects keyed by node id
interface TextMeasurer {
  measure(text: string, style: TextStyle, maxWidth?: number): { width: number; height: number; lines?: string[] };
}
```

### Render contract

```ts
interface RenderBackend {
  beginFrame(frame: FrameInfo): void;
  endFrame(): void;
  drawQuad(cmd: QuadCommand): void;
  drawNineSlice(cmd: NineSliceCommand): void;
  drawText(cmd: TextCommand): void;
  pushClip(rect: Rect): void;   // intersects with the current clip
  popClip(): void;
  createTexture(source: TextureSource): TextureHandle;
  destroyTexture(handle: TextureHandle): void;
  setViewport(viewport: Viewport): void;
  flush(): void;
}
```

Core emits: background quad → texture quad or nine-slice → text → children (with `pushClip`/`popClip` around children when `overflow: hidden`). `zIndex` sorts siblings for both paint and hit order.

### `ResourceCache<T>`

Async cache with states `idle | loading | ready | error`: `load(key)`, `get(key)`, `getState(key)`, `delete(key)`, `clear()`.


## NDUI 门面（推荐入口）

`@ndui/core` 导出 `createNDUI(config)` / `new NDUI(config)`，负责把 XML 界面数据 + 核心能力 + 胶水层组装成完整 UI。

```ts
interface NDUIConfig {
  glue: PlatformGlue;            // 平台胶水层，提供 render/input/texture/callback
  layout: LayoutProvider;        // 例如 createFlexLayoutProvider()
  theme?: Theme;
  textMeasurer?: TextMeasurer;   // 默认取 glue.textMeasurer 或内置度量
  width?: number;
  height?: number;
  dpr?: number;
  readText?: (location: string) => Promise<string>; // 可选：覆盖默认 XML 文本读取
}
```

| 方法 | 说明 |
|---|---|
| `await load(location, { readText? })` | 读取并解析 XML（`@ndui/markup`），相对 `location` 解析 `src`/`*-src` 并经 `glue.loadTexture(url)` 获取 `TextureHandle`，生成 `UINode` 树并执行布局；返回 `{ root, textures }` |
| `render({ force?, time? })` | 通过 `glue.backend` 渲染，返回是否发生绘制 |
| `resize(width, height, dpr?)` | 更新视口并同步给胶水层与布局 |
| `layout()` | 手动触发布局 |
| `getTexture(refOrUrl)` | 取 `load` 解析出的纹理句柄 |
| `getNode(id)` / `getRect(id)` / `getState(id)` / `getResolvedStyle(id)` | 读取 UI 数据 |
| `setText` / `setStyle` / `setStates` / `setRole` / `setTexture` / `setVisible` / `setDisabled` / `setSelected` / `setTheme` | 修改界面，自动标脏 |
| `setPointerCapture` / `releasePointerCapture` | 供业务回调在拖拽等场景使用 |
| `invalidate()` / `invalidateRender()` / `hitTest(x, y)` / `destroy()` | 其余控制 |

- XML 里的 `on-click="action"` 等动作在事件命中/冒泡时通过 `glue.reportCallback({ action, event })` 上报给 Example；`event` 是当前派发时刻的快照（含 `target`、`currentTarget`、`x/y`、`pointerId`）。
- `selected` 状态：`UINode.selected` 或 `setSelected(id, bool)`；样式叠加顺序为 主题 → 节点样式 → `normal` → `selected` → `hover` → `pressed` → `disabled`。
- 低层 `createUI(config)` / `UI` 仍保留，用于直接构造 `UINode` 的测试与编程场景（`config.onAction` 可接管动作回调）。

## @ndui/markup（XML 界面描述）

```ts
parseXML(source): XmlElement
parseStyleText(styleText): Record<string, unknown>
parseMarkup(source): { root: MarkupNode; textures: string[] }
loadMarkup(location, { readText? }): Promise<ParsedMarkup> // 默认用 fetch 读取
```

XML 约定：
- 任意标签映射为 `UINode`，`id` 可选（省略时自动生成唯一 `__auto_N`，需要业务操作的节点请显式写 `id`，显式 id 重复会报错）；`<text>` 的内容（或 `text` 属性）映射为节点文字。
- `style` 支持：`display`、`position`、`flex-direction`、`flex-wrap`、`justify-content`、`align-items`、`align-self`、`align-content`、`flex-grow`、`flex-shrink`、`flex-basis`、`width/height/min-*/max-*`、`padding/margin`（1–4 值简写）、`gap/row-gap/column-gap`、`top/right/bottom/left`、`z-index`、`overflow`、`opacity`、`background(-color)`、`color`、`font-family`、`font-size`、`font-weight`、`line-height`、`text-align`、`vertical-align`。样式属性也可直接写成同名属性（如 `flex-grow="1"`）。
- 数值单位：无单位数字或 `px`；尺寸支持 `auto` 与 `%`。
- 纹理：`src`（别名 `texture`）为默认纹理，`hover-src` / `pressed-src` / `selected-src` / `disabled-src` 映射对应状态纹理，`nine-slice="16"` 或 `"top right bottom left"`。
- 动作：`on-click`、`on-tap`、`on-pointer-down/move/up/cancel/enter/leave`，值为动作名。
- 标记：`visible`、`disabled`、`selected`、`pointer-events="auto|none"`。
- 解析器纯 JS 实现，支持 XML 声明、注释、CDATA、实体（`&amp; &lt; &gt; &quot; &apos;` 与数字实体）、自闭合标签；不支持 DTD/命名空间。

## @ndui/glue（平台胶水层）

```ts
createH5Glue({ canvas, renderer: 'webgl' | 'claygl', clearColor?, dpr?, antialias?, autoClear? }): GlueLayer
createMinigameGlue({ platform, createCanvas, screenWidth, screenHeight, dpr?, clearColor?, loadImage? }): GlueLayer

interface GlueLayer extends PlatformGlue {
  backend: WebGLRenderBackend | ClayGLRenderBackend;
  textMeasurer: TextMeasurer;
  onCallback(handler: (message: CallbackMessage) => void): () => void;
  onPointer(callback): () => void;       // 归一化后的输入消息
  loadTexture(url: string): Promise<TextureHandle>;
  setViewport(viewport): void;
  reportCallback(message: CallbackMessage): void; // NDUI → 胶水层 → Example
  destroy(): void;
}
```

胶水层只负责：平台渲染（含 `createTexture/loadTexture`）、输入消息归一化、回调消息上报。它不解析 XML、不做布局、不含业务状态。

## Built-in providers / adapters

### `@ndui/layout-flex`

`createFlexLayoutProvider()` — pure JS Flexbox + Block. Supports direction/reverse, wrap, justify/align/alignContent, grow/shrink/basis with min/max clamping, gap/rowGap/columnGap, padding/margin, percentages, absolute positioning, text wrapping via `TextMeasurer`. `display: grid` throws a hint to use `@ndui/layout-taffy`.

### `@ndui/layout-taffy`

`createTaffyLayoutProvider(runtime)` — pass a module namespace with `TaffyTree`, `Display`, `BoxSizing`, `FlexDirection`, `FlexWrap`, `AlignItems`, `AlignContent`, `Position`, `Overflow`, `Dimension` (e.g. `await import('@taffyjs/wasm')` or `@taffyjs/node`). Disables layout rounding to keep float parity with the JS provider.

### `@ndui/text-canvas`

- `CanvasTextMeasurer(options?)` — `options.createCanvas(width, height)` or `options.measureContext` for non-DOM environments.
- `CanvasTextRasterizer(options?)` — rasterizes white text to a canvas (`scale` default 2) with an LRU cache; implements `TextMeasurer`.
- Both backends expose `textMeasurer` (and accept `textRasterizer` / `textMeasurer` options).

### `@ndui/render-webgl` / `@ndui/render-claygl`

Options: `{ canvas, dpr?, clearColor?, autoClear?, textRasterizer?, textMeasurer?, ... }`. Both expose `drawCalls`, `quadCount`, `textMeasurer`, `gl`.

- WebGL: batches consecutive quads by texture, single-quad nine-slice fragment UV mapping, scissor clip stack, white 1×1 texture for solid quads.
- ClayGL: same shader pushed through ClayGL `Renderer.renderPass` with a dynamic `Geometry` / `Mesh` / `Material` / `Texture2D`. The vendored ClayGL subset (Renderer, Shader, Mesh, Material, Geometry, Texture2D) is bundled from the in-repo source at `packages/render-claygl/vendor/source/` into `packages/render-claygl/vendor/claygl.js` via `npm run vendor:claygl`.

### `@ndui/input-dom`

`createDOMInputBackend({ canvas, getViewport, target?, preventDefault?, touchActionNone? })` — pointer events with mouse/touch fallback; maps client coordinates to UI logical coords via canvas bounding rect.

### `@ndui/input-minigame`

`createMinigameInputBackend({ platform, getViewport?, canvasWidth?, canvasHeight?, coordinateScale?, mapPoint? })` — wraps `onTouchStart/Move/End/Cancel`, maps `changedTouches`/`touches` to normalized events (`pointerType: 'touch'`).
