import { parseColor } from './color.js';
import {
  createLayoutTree,
  normalizeInsets,
  resolveAppearance,
  resolveAppearanceWithFlags,
  resolveTextStyle,
  stateForNode,
  type ResolvedAppearance
} from './style.js';
import { createDefaultTextMeasurer } from './text.js';
import type {
  EventHandlers,
  FrameInfo,
  InputBackend,
  LayoutProvider,
  NormalizedPointerEvent,
  Rect,
  RenderBackend,
  Style,
  TextMeasurer,
  Theme,
  UINode,
  UIEvent,
  UIEventType,
  UIState,
  Viewport
} from './types.js';

export interface UIConfig {
  root: UINode;
  layout: LayoutProvider;
  textMeasurer?: TextMeasurer;
  theme?: Theme;
  width?: number;
  height?: number;
  hover?: boolean;
  onAction?: (action: string, event: UIEvent) => void;
}

interface RTNode {
  def: UINode;
  id: string;
  parent: RTNode | null;
  children: RTNode[];
  paintChildren: RTNode[];
  rect: Rect;
}

interface DownRecord {
  node: RTNode;
  x: number;
  y: number;
}

class UIEventImpl implements UIEvent {
  target!: UINode;
  currentTarget!: UINode;
  phase: 'capture' | 'target' | 'bubble' = 'target';
  defaultPrevented = false;
  private stopped = false;
  private immediateStopped = false;

  constructor(
    readonly type: UIEventType,
    readonly x: number,
    readonly y: number,
    readonly pointerId: number,
    readonly button: number | undefined,
    readonly timeStamp: number
  ) {}

  get propagationStopped(): boolean {
    return this.stopped;
  }

  get immediatePropagationStopped(): boolean {
    return this.immediateStopped;
  }

  stopPropagation(): void {
    this.stopped = true;
  }

  stopImmediatePropagation(): void {
    this.stopped = true;
    this.immediateStopped = true;
  }

  preventDefault(): void {
    this.defaultPrevented = true;
  }
}

const HANDLER_KEYS: Record<UIEventType, (keyof EventHandlers)[]> = {
  pointerdown: ['onPointerDown'],
  pointermove: ['onPointerMove'],
  pointerup: ['onPointerUp'],
  pointercancel: ['onPointerCancel'],
  click: ['onClick', 'onTap'],
  pointerenter: ['onPointerEnter'],
  pointerleave: ['onPointerLeave']
};

function pointInRect(x: number, y: number, r: Rect): boolean {
  return x >= r.x && y >= r.y && x < r.x + r.width && y < r.y + r.height;
}

function intersectRects(a: Rect | null, b: Rect): Rect | null {
  if (!a) return { ...b };
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  if (x2 <= x1 || y2 <= y1) return { x: x1, y: y1, width: 0, height: 0 };
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

const ZERO_RECT: Rect = { x: 0, y: 0, width: 0, height: 0 };

export class UI {
  readonly layoutProvider: LayoutProvider;
  textMeasurer: TextMeasurer;
  theme: Theme;
  hoverEnabled: boolean;
  private readonly onAction?: (action: string, event: UIEvent) => void;

  private root: RTNode;
  private nodeMap = new Map<string, RTNode>();
  private viewport: Viewport;
  private dirtyLayout = true;
  private dirtyRender = true;

  private hoverTarget: RTNode | null = null;
  private hoveredNodes = new Set<RTNode>();
  private pressedByPointer = new Map<number, RTNode[]>();
  private pressedNodes = new Set<RTNode>();
  private downTargets = new Map<number, DownRecord>();
  private captures = new Map<number, RTNode>();

  layoutCount = 0;
  renderCount = 0;

  constructor(config: UIConfig) {
    this.layoutProvider = config.layout;
    this.textMeasurer = config.textMeasurer ?? createDefaultTextMeasurer();
    this.theme = config.theme ?? {};
    this.hoverEnabled = config.hover !== false;
    this.onAction = config.onAction;
    this.viewport = { width: config.width ?? 0, height: config.height ?? 0 };
    this.root = this.buildNode(config.root, null);
  }

  private buildNode(def: UINode, parent: RTNode | null): RTNode {
    if (!def.id) throw new Error('UINode requires an id');
    if (this.nodeMap.has(def.id)) throw new Error(`Duplicate UINode id: ${def.id}`);
    const rt: RTNode = {
      def,
      id: def.id,
      parent,
      children: [],
      paintChildren: [],
      rect: { ...ZERO_RECT }
    };
    this.nodeMap.set(def.id, rt);
    rt.children = (def.children ?? []).map((child) => this.buildNode(child, rt));
    return rt;
  }

  get width(): number {
    return this.viewport.width;
  }

  get height(): number {
    return this.viewport.height;
  }

  get needsLayout(): boolean {
    return this.dirtyLayout;
  }

  get needsRender(): boolean {
    return this.dirtyRender;
  }

  getNode(id: string): UINode | undefined {
    return this.nodeMap.get(id)?.def;
  }

  getRect(id: string): Rect | undefined {
    const rt = this.nodeMap.get(id);
    return rt ? { ...rt.rect } : undefined;
  }

  getState(id: string): UIState | undefined {
    const rt = this.nodeMap.get(id);
    if (!rt) return undefined;
    return stateForNode(
      rt.def,
      this.hoveredNodes.has(rt),
      this.pressedNodes.has(rt),
      Boolean(rt.def.selected)
    );
  }

  getResolvedStyle(id: string): ResolvedAppearance | undefined {
    const rt = this.nodeMap.get(id);
    if (!rt) return undefined;
    return this.resolveNode(rt);
  }

  private resolveNode(rt: RTNode): ResolvedAppearance {
    return resolveAppearanceWithFlags(rt.def, this.theme, {
      hovered: this.hoveredNodes.has(rt),
      pressed: this.pressedNodes.has(rt),
      selected: Boolean(rt.def.selected),
      disabled: Boolean(rt.def.disabled)
    });
  }

  resize(width: number, height: number, dpr?: number): void {
    this.viewport = { width, height, dpr };
    this.invalidate();
  }

  setTheme(theme: Theme): void {
    this.theme = theme;
    this.invalidate();
  }

  invalidate(): void {
    this.dirtyLayout = true;
    this.dirtyRender = true;
  }

  invalidateRender(): void {
    this.dirtyRender = true;
  }

  setStyle(id: string, patch: Partial<Style>): void {
    const rt = this.requireNode(id);
    rt.def.style = { ...(rt.def.style ?? {}), ...patch };
    this.touchLayout(patch);
  }

  setStates(id: string, states: UINode['states']): void {
    const rt = this.requireNode(id);
    rt.def.states = states;
    this.invalidate();
  }

  setRole(id: string, role: string | undefined): void {
    const rt = this.requireNode(id);
    rt.def.role = role;
    this.invalidate();
  }

  setText(id: string, text: string): void {
    const rt = this.requireNode(id);
    rt.def.text = text;
    this.invalidate();
  }

  setTexture(id: string, texture: UINode['texture'], nineSlice?: UINode['nineSlice']): void {
    const rt = this.requireNode(id);
    rt.def.texture = texture;
    if (nineSlice !== undefined) rt.def.nineSlice = nineSlice;
    this.invalidateRender();
  }

  setVisible(id: string, visible: boolean): void {
    const rt = this.requireNode(id);
    rt.def.visible = visible;
    this.invalidate();
  }

  setDisabled(id: string, disabled: boolean): void {
    const rt = this.requireNode(id);
    rt.def.disabled = disabled;
    this.recomputePressed();
    this.invalidateRender();
  }

  setSelected(id: string, selected: boolean): void {
    const rt = this.requireNode(id);
    rt.def.selected = selected;
    this.invalidateRender();
  }

  private touchLayout(patch: Partial<Style>): void {
    const keys = Object.keys(patch);
    const renderOnly = keys.every(
      (k) =>
        k === 'opacity' ||
        k === 'backgroundColor' ||
        k === 'color' ||
        k === 'zIndex'
    );
    if (renderOnly) {
      this.invalidateRender();
      if ('zIndex' in patch) this.sortPaintChildren();
    } else {
      this.invalidate();
    }
  }

  private requireNode(id: string): RTNode {
    const rt = this.nodeMap.get(id);
    if (!rt) throw new Error(`Unknown UINode id: ${id}`);
    return rt;
  }

  layout(): void {
    for (const rt of this.nodeMap.values()) rt.rect = { ...ZERO_RECT };
    const layoutRoot = createLayoutTree(this.root.def, (node) => this.resolveForDef(node));
    if (layoutRoot) {
      const result = this.layoutProvider.computeLayout(
        layoutRoot,
        { width: this.viewport.width, height: this.viewport.height },
        this.textMeasurer
      );
      for (const [id, rect] of Object.entries(result.rects)) {
        const rt = this.nodeMap.get(id);
        if (rt) rt.rect = { ...rect };
      }
    }
    this.sortPaintChildren();
    this.dirtyLayout = false;
    this.dirtyRender = true;
    this.layoutCount++;
  }

  private resolveForDef(def: UINode): ResolvedAppearance {
    const rt = this.nodeMap.get(def.id);
    if (!rt) return resolveAppearance(def, this.theme, 'normal');
    return this.resolveNode(rt);
  }

  private sortPaintChildren(): void {
    for (const rt of this.nodeMap.values()) {
      const indexed = rt.children.map((c, i) => ({
        c,
        i,
        z: this.resolveNode(c).style.zIndex ?? 0
      }));
      indexed.sort((a, b) => a.z - b.z || a.i - b.i);
      rt.paintChildren = indexed.map((entry) => entry.c);
    }
  }

  render(backend: RenderBackend, opts: { force?: boolean; time?: number } = {}): boolean {
    if (!this.dirtyRender && !opts.force) return false;
    if (this.dirtyLayout) this.layout();
    const frame: FrameInfo = {
      viewport: { ...this.viewport },
      time: opts.time ?? Date.now()
    };
    backend.setViewport(frame.viewport);
    backend.beginFrame(frame);
    this.paintNode(backend, this.root, 1);
    backend.endFrame();
    this.dirtyRender = false;
    this.renderCount++;
    return true;
  }

  private paintNode(backend: RenderBackend, rt: RTNode, parentOpacity: number): void {
    if (rt.def.visible === false) return;
    const res = this.resolveNode(rt);
    const style = res.style;
    if (style.display === 'none') return;
    const rect = rt.rect;
    if (rect.width <= 0 || rect.height <= 0) return;
    const opacity = Math.max(0, Math.min(1, parentOpacity * (style.opacity ?? 1)));
    if (opacity <= 0) return;

    if (style.backgroundColor != null) {
      const color = parseColor(style.backgroundColor);
      if (color[3] > 0) {
        backend.drawQuad({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          color,
          opacity
        });
      }
    }

    if (res.texture != null) {
      if (res.nineSlice) {
        backend.drawNineSlice({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          texture: res.texture,
          border: res.nineSlice,
          color: [1, 1, 1, 1],
          opacity,
          uv: rt.def.uv
        });
      } else {
        backend.drawQuad({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          texture: res.texture,
          color: [1, 1, 1, 1],
          opacity,
          uv: rt.def.uv
        });
      }
    }

    if (rt.def.text != null && rt.def.text.length > 0) {
      const pad = normalizeInsets(style.padding);
      const x = rect.x + pad.left;
      const y = rect.y + pad.top;
      const width = Math.max(0, rect.width - pad.left - pad.right);
      const height = Math.max(0, rect.height - pad.top - pad.bottom);
      backend.drawText({
        x,
        y,
        width,
        height,
        text: rt.def.text,
        style: resolveTextStyle(style),
        color: parseColor(style.color ?? '#ffffff'),
        opacity,
        align: style.textAlign ?? 'left',
        verticalAlign: style.verticalAlign ?? 'top'
      });
    }

    const clips = style.overflow === 'hidden';
    if (clips) backend.pushClip(rect);
    for (const child of rt.paintChildren) {
      this.paintNode(backend, child, opacity);
    }
    if (clips) backend.popClip();
  }

  hitTest(x: number, y: number): UINode | null {
    if (this.dirtyLayout) this.layout();
    return this.hitTestNode(this.root, x, y, null)?.def ?? null;
  }

  private hitTestNode(rt: RTNode, x: number, y: number, clip: Rect | null): RTNode | null {
    if (rt.def.visible === false) return null;
    const res = this.resolveNode(rt);
    if (res.style.display === 'none') return null;
    const rect = rt.rect;
    if (rect.width <= 0 || rect.height <= 0) return null;
    if (clip && !pointInRect(x, y, clip)) return null;

    const childClip = res.style.overflow === 'hidden' ? intersectRects(clip, rect) : clip;
    for (let i = rt.paintChildren.length - 1; i >= 0; i--) {
      const hit = this.hitTestNode(rt.paintChildren[i], x, y, childClip);
      if (hit) return hit;
    }
    if (rt.def.pointerEvents === 'none') return null;
    if (!pointInRect(x, y, rect)) return null;
    if (clip && !pointInRect(x, y, clip)) return null;
    return rt;
  }

  connectInput(input: InputBackend): () => void {
    return input.onPointer((event) => this.handlePointerEvent(event));
  }

  setPointerCapture(pointerId: number, nodeId: string): void {
    this.captures.set(pointerId, this.requireNode(nodeId));
  }

  releasePointerCapture(pointerId: number): void {
    this.captures.delete(pointerId);
  }

  handlePointerEvent(e: NormalizedPointerEvent): boolean {
    if (this.dirtyLayout) this.layout();
    switch (e.type) {
      case 'down':
        return this.onDown(e);
      case 'move':
        return this.onMove(e);
      case 'up':
        return this.onUp(e);
      case 'cancel':
        return this.onCancel(e);
    }
  }

  private onDown(e: NormalizedPointerEvent): boolean {
    const target = this.captures.get(e.pointerId) ?? this.hitTestNode(this.root, e.x, e.y, null);
    if (!target) return false;
    this.downTargets.set(e.pointerId, { node: target, x: e.x, y: e.y });
    this.pressedByPointer.set(e.pointerId, this.pathNodes(target));
    this.recomputePressed();
    this.dispatch('pointerdown', target, e);
    return true;
  }

  private onMove(e: NormalizedPointerEvent): boolean {
    const hit = this.hitTestNode(this.root, e.x, e.y, null);
    if (this.hoverEnabled && e.pointerType !== 'touch') {
      this.updateHover(hit, e);
    }
    const target = this.captures.get(e.pointerId) ?? hit;
    if (!target) return false;
    this.dispatch('pointermove', target, e);
    return true;
  }

  private onUp(e: NormalizedPointerEvent): boolean {
    const captured = this.captures.get(e.pointerId) ?? null;
    this.captures.delete(e.pointerId);
    const hit = this.hitTestNode(this.root, e.x, e.y, null);
    const target = captured ?? hit;
    const down = this.downTargets.get(e.pointerId) ?? null;
    this.downTargets.delete(e.pointerId);
    this.pressedByPointer.delete(e.pointerId);
    this.recomputePressed();

    if (target) this.dispatch('pointerup', target, e);

    if (down && hit && !captured && this.isDisabledInPath(down.node)) {
      return true;
    }
    if (down && hit && !captured) {
      let clickTarget: RTNode | null = null;
      if (this.isSelfOrAncestor(down.node, hit)) clickTarget = down.node;
      else if (this.isSelfOrAncestor(hit, down.node)) clickTarget = hit;
      if (clickTarget) {
        this.dispatch('click', clickTarget, e);
      }
    }
    return Boolean(target);
  }

  private onCancel(e: NormalizedPointerEvent): boolean {
    const captured = this.captures.get(e.pointerId) ?? null;
    this.captures.delete(e.pointerId);
    const down = this.downTargets.get(e.pointerId) ?? null;
    this.downTargets.delete(e.pointerId);
    this.pressedByPointer.delete(e.pointerId);
    this.recomputePressed();
    const target = captured ?? down?.node ?? null;
    if (!target) return false;
    this.dispatch('pointercancel', target, e);
    return true;
  }

  private updateHover(hit: RTNode | null, e: NormalizedPointerEvent): void {
    const newPath = hit ? this.pathNodes(hit) : [];
    let changed = newPath.length !== this.hoveredNodes.size;
    if (!changed) {
      for (const n of newPath) {
        if (!this.hoveredNodes.has(n)) {
          changed = true;
          break;
        }
      }
    }
    const oldTarget = this.hoverTarget;
    if (!changed && oldTarget === hit) return;
    this.hoveredNodes = new Set(newPath);
    this.hoverTarget = hit;
    this.invalidateRender();
    if (oldTarget && oldTarget !== hit) this.dispatch('pointerleave', oldTarget, e);
    if (hit) this.dispatch('pointerenter', hit, e);
  }

  private recomputePressed(): void {
    const next = new Set<RTNode>();
    for (const path of this.pressedByPointer.values()) {
      for (const node of path) next.add(node);
    }
    let changed = next.size !== this.pressedNodes.size;
    if (!changed) {
      for (const n of next) {
        if (!this.pressedNodes.has(n)) {
          changed = true;
          break;
        }
      }
    }
    if (!changed) return;
    this.pressedNodes = next;
    this.invalidateRender();
  }

  private pathNodes(node: RTNode): RTNode[] {
    const path: RTNode[] = [];
    let cur: RTNode | null = node;
    while (cur) {
      path.push(cur);
      cur = cur.parent;
    }
    return path;
  }

  private isSelfOrAncestor(ancestor: RTNode, node: RTNode): boolean {
    let cur: RTNode | null = node;
    while (cur) {
      if (cur === ancestor) return true;
      cur = cur.parent;
    }
    return false;
  }

  private isDisabledInPath(node: RTNode): boolean {
    let cur: RTNode | null = node;
    while (cur) {
      if (cur.def.disabled) return true;
      cur = cur.parent;
    }
    return false;
  }

  private dispatch(type: UIEventType, target: RTNode, e: NormalizedPointerEvent): void {
    const path = this.pathNodes(target);
    const event = new UIEventImpl(type, e.x, e.y, e.pointerId, e.button, e.timeStamp);
    event.target = target.def;

    for (let i = path.length - 1; i >= 0; i--) {
      const def = path[i].def;
      if (!def.capture) continue;
      event.currentTarget = def;
      event.phase = 'capture';
      this.invokeHandlers(def.capture, type, event);
      if (event.propagationStopped) return;
    }

    event.phase = 'target';
    event.currentTarget = target.def;
    this.invokeNode(target.def, type, event);
    if (event.propagationStopped) return;

    for (let i = 1; i < path.length; i++) {
      const def = path[i].def;
      event.phase = 'bubble';
      event.currentTarget = def;
      this.invokeNode(def, type, event);
      if (event.propagationStopped) return;
    }
  }

  private invokeNode(def: UINode, type: UIEventType, event: UIEventImpl): void {
    this.invokeHandlers(def, type, event);
    if (event.immediatePropagationStopped) return;
    const action = def.actions?.[type];
    if (action) {
      const snapshot: UIEvent = {
        type: event.type,
        x: event.x,
        y: event.y,
        pointerId: event.pointerId,
        button: event.button,
        timeStamp: event.timeStamp,
        target: event.target,
        currentTarget: def,
        phase: event.phase,
        get defaultPrevented() {
          return event.defaultPrevented;
        },
        stopPropagation: () => event.stopPropagation(),
        stopImmediatePropagation: () => event.stopImmediatePropagation(),
        preventDefault: () => event.preventDefault()
      };
      this.onAction?.(action, snapshot);
    }
  }

  private invokeHandlers(handlers: EventHandlers, type: UIEventType, event: UIEventImpl): void {
    const keys = HANDLER_KEYS[type];
    for (const key of keys) {
      const fn = handlers[key];
      if (fn) fn(event);
      if (event.immediatePropagationStopped) return;
    }
  }
}

export function createRawUI(config: UIConfig): UI {
  return new UI(config);
}
