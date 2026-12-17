export type RGBA = [number, number, number, number];

export type Dimension = number | `${number}%` | 'auto';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type EdgesInput =
  | number
  | [number, number]
  | [number, number, number, number]
  | { top?: number; right?: number; bottom?: number; left?: number };

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export type ColorInput = string | RGBA;

export type UIState = 'normal' | 'hover' | 'pressed' | 'selected' | 'disabled';

export interface TextStyle {
  color?: ColorInput;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number | 'normal' | 'bold';
  lineHeight?: number;
  textAlign?: 'left' | 'center' | 'right';
  verticalAlign?: 'top' | 'middle' | 'bottom';
}

export type AlignItems = 'flex-start' | 'flex-end' | 'center' | 'stretch';
export type AlignContent =
  | 'flex-start'
  | 'flex-end'
  | 'center'
  | 'stretch'
  | 'space-between'
  | 'space-around'
  | 'space-evenly';
export type JustifyContent =
  | 'flex-start'
  | 'flex-end'
  | 'center'
  | 'space-between'
  | 'space-around'
  | 'space-evenly';

export interface Style extends TextStyle {
  display?: 'flex' | 'block' | 'grid' | 'none';
  position?: 'relative' | 'absolute';
  flexDirection?: 'row' | 'column' | 'row-reverse' | 'column-reverse';
  flexWrap?: 'nowrap' | 'wrap' | 'wrap-reverse';
  justifyContent?: JustifyContent;
  alignItems?: AlignItems;
  alignSelf?: AlignItems | 'auto';
  alignContent?: AlignContent;
  flexGrow?: number;
  flexShrink?: number;
  flexBasis?: Dimension;
  width?: Dimension;
  height?: Dimension;
  minWidth?: Dimension;
  minHeight?: Dimension;
  maxWidth?: Dimension;
  maxHeight?: Dimension;
  padding?: EdgesInput;
  margin?: EdgesInput;
  gap?: number;
  rowGap?: number;
  columnGap?: number;
  top?: Dimension;
  right?: Dimension;
  bottom?: Dimension;
  left?: Dimension;
  zIndex?: number;
  overflow?: 'visible' | 'hidden';
  opacity?: number;
  backgroundColor?: ColorInput | null;
}

export type TextureHandle = object | string | number;
export type TextureSource = unknown;

export interface AppearanceOverride extends Partial<Style> {
  texture?: TextureHandle | null;
  nineSlice?: Insets | number | null;
}

export type Theme = Record<string, AppearanceOverride>;

export type UIEventType =
  | 'pointerdown'
  | 'pointermove'
  | 'pointerup'
  | 'pointercancel'
  | 'click'
  | 'pointerenter'
  | 'pointerleave';

export interface UIEvent {
  readonly type: UIEventType;
  readonly x: number;
  readonly y: number;
  readonly pointerId: number;
  readonly button?: number;
  readonly timeStamp: number;
  readonly target: UINode;
  readonly currentTarget: UINode;
  readonly phase: 'capture' | 'target' | 'bubble';
  readonly defaultPrevented: boolean;
  stopPropagation(): void;
  stopImmediatePropagation(): void;
  preventDefault(): void;
}

export type UIEventHandler = (event: UIEvent) => void;

export interface EventHandlers {
  onClick?: UIEventHandler;
  onTap?: UIEventHandler;
  onPointerDown?: UIEventHandler;
  onPointerMove?: UIEventHandler;
  onPointerUp?: UIEventHandler;
  onPointerCancel?: UIEventHandler;
  onPointerEnter?: UIEventHandler;
  onPointerLeave?: UIEventHandler;
}

export type UIActionType =
  | 'click'
  | 'pointerdown'
  | 'pointermove'
  | 'pointerup'
  | 'pointercancel'
  | 'pointerenter'
  | 'pointerleave';

export type NodeActions = Partial<Record<UIActionType, string>>;

export interface CallbackMessage {
  action: string;
  event: UIEvent;
}

export interface PlatformGlue {
  readonly backend: RenderBackend;
  readonly textMeasurer?: TextMeasurer;
  loadTexture(url: string): Promise<TextureHandle>;
  onPointer(callback: (event: NormalizedPointerEvent) => void): () => void;
  setViewport(viewport: Viewport): void;
  reportCallback(message: CallbackMessage): void;
  destroy?(): void;
}

export interface UINode extends EventHandlers {
  id: string;
  role?: string;
  actions?: NodeActions;
  selected?: boolean;
  style?: Style;
  states?: Partial<Record<UIState, AppearanceOverride>>;
  texture?: TextureHandle | null;
  nineSlice?: Insets | number;
  uv?: [number, number, number, number];
  text?: string;
  children?: UINode[];
  visible?: boolean;
  disabled?: boolean;
  pointerEvents?: 'auto' | 'none';
  capture?: EventHandlers;
}

export interface NormalizedPointerEvent {
  type: 'down' | 'move' | 'up' | 'cancel';
  x: number;
  y: number;
  pointerId: number;
  button?: number;
  timeStamp: number;
  pointerType?: 'mouse' | 'touch' | 'pen' | 'unknown';
}

export interface InputBackend {
  onPointer(callback: (event: NormalizedPointerEvent) => void): () => void;
}

export interface LayoutNode {
  id: string;
  style: Style;
  text?: string;
  children: LayoutNode[];
}

export interface TextMeasureResult {
  width: number;
  height: number;
  lines?: string[];
}

export interface TextMeasurer {
  measure(text: string, style: TextStyle, maxWidth?: number): TextMeasureResult;
}

export interface LayoutResult {
  rects: Record<string, Rect>;
}

export interface LayoutProvider {
  readonly name?: string;
  computeLayout(root: LayoutNode, viewport: Size, measure: TextMeasurer): LayoutResult;
}

export interface Viewport {
  width: number;
  height: number;
  dpr?: number;
}

export interface FrameInfo {
  viewport: Viewport;
  time: number;
}

export interface QuadCommand {
  x: number;
  y: number;
  width: number;
  height: number;
  color: RGBA;
  opacity: number;
  texture?: TextureHandle | null;
  uv?: [number, number, number, number];
}

export interface NineSliceCommand {
  x: number;
  y: number;
  width: number;
  height: number;
  texture: TextureHandle;
  border: Insets;
  color: RGBA;
  opacity: number;
  uv?: [number, number, number, number];
}

export interface TextCommand {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  style: TextStyle;
  color: RGBA;
  opacity: number;
  align: 'left' | 'center' | 'right';
  verticalAlign: 'top' | 'middle' | 'bottom';
}

export interface RenderBackend {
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
