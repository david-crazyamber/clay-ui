import { loadMarkup, type MarkupNode } from '@ndui/markup';
import { createStyleTween, type TweenOptions, type TweenStylePatch } from './animate.js';
import { createDefaultTextMeasurer } from './text.js';
import { TweenManager, type Tween } from './tween.js';
import { UI } from './ui.js';
import type {
  AppearanceOverride,
  LayoutProvider,
  NormalizedPointerEvent,
  PlatformGlue,
  Rect,
  Style,
  TextMeasurer,
  TextureHandle,
  Theme,
  UINode,
  UIState,
  Viewport
} from './types.js';

export interface NDUIConfig {
  glue: PlatformGlue;
  layout: LayoutProvider;
  theme?: Theme;
  textMeasurer?: TextMeasurer;
  width?: number;
  height?: number;
  dpr?: number;
  readText?: (location: string) => Promise<string>;
}

export interface NDUIUserOptions {
  readText?: (location: string) => Promise<string>;
}

export interface NDUILoadResult {
  root: UINode;
  textures: Map<string, TextureHandle>;
}

function normalizePath(path: string): string {
  const leading = path.startsWith('/');
  const parts: string[] = [];
  for (const segment of path.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') parts.pop();
    else parts.push(segment);
  }
  return (leading ? '/' : '') + parts.join('/');
}

function resolveAssetLocation(baseLocation: string, ref: string): string {
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(ref) || ref.startsWith('/')) return ref;
  const basePath = baseLocation.split(/[?#]/)[0];
  const slash = basePath.lastIndexOf('/');
  const dir = slash >= 0 ? basePath.slice(0, slash + 1) : '';
  return normalizePath(dir + ref);
}

interface ActiveTween {
  id: string;
  props: Set<string>;
  tween: Tween;
}

function materializeNode(
  node: MarkupNode,
  textures: Map<string, TextureHandle>
): UINode {
  const out: UINode = { id: node.id };
  if (node.role !== undefined) out.role = node.role;
  if (node.style) out.style = node.style as Style;
  if (node.texture != null) out.texture = textures.get(node.texture) ?? node.texture;
  if (node.nineSlice !== undefined) out.nineSlice = node.nineSlice;
  if (node.text !== undefined) out.text = node.text;
  if (node.visible !== undefined) out.visible = node.visible;
  if (node.disabled !== undefined) out.disabled = node.disabled;
  if (node.selected !== undefined) out.selected = node.selected;
  if (node.pointerEvents !== undefined) out.pointerEvents = node.pointerEvents;
  if (node.actions) out.actions = { ...node.actions };
  if (node.states) {
    const states: Partial<Record<UIState, AppearanceOverride>> = {};
    for (const [state, override] of Object.entries(node.states)) {
      const appearance: AppearanceOverride = {};
      if (override.texture != null) {
        appearance.texture = textures.get(override.texture) ?? override.texture;
      }
      states[state as UIState] = appearance;
    }
    out.states = states;
  }
  if (node.children && node.children.length > 0) {
    out.children = node.children.map((child) => materializeNode(child, textures));
  }
  return out;
}

export class NDUI {
  readonly glue: PlatformGlue;
  readonly layoutProvider: LayoutProvider;
  readonly textMeasurer: TextMeasurer;

  private theme: Theme;
  private width: number;
  private height: number;
  private dpr?: number;
  private readonly readText?: (location: string) => Promise<string>;
  private readonly unsubscribeInput: () => void;
  private ui: UI | null = null;
  private textures = new Map<string, TextureHandle>();
  private readonly tweenManager = new TweenManager();
  private activeTweens = new Set<ActiveTween>();
  private lastTweenTime: number | null = null;

  constructor(config: NDUIConfig) {
    this.glue = config.glue;
    this.layoutProvider = config.layout;
    this.theme = config.theme ?? {};
    this.textMeasurer =
      config.textMeasurer ?? config.glue.textMeasurer ?? createDefaultTextMeasurer();
    this.width = config.width ?? 0;
    this.height = config.height ?? 0;
    this.dpr = config.dpr;
    this.readText = config.readText;
    this.syncGlueViewport();
    this.unsubscribeInput = this.glue.onPointer((event: NormalizedPointerEvent) => {
      this.ui?.handlePointerEvent(event);
    });
  }

  get loaded(): boolean {
    return this.ui !== null;
  }

  getSize(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  async load(location: string, options: NDUIUserOptions = {}): Promise<NDUILoadResult> {
    const parsed = await loadMarkup(location, {
      readText: options.readText ?? this.readText
    });

    const urlHandles = new Map<string, TextureHandle>();
    const resolved = await Promise.all(
      parsed.textures.map(async (ref) => {
        const url = resolveAssetLocation(location, ref);
        let handle = urlHandles.get(url);
        if (!handle) {
          handle = await this.glue.loadTexture(url);
          urlHandles.set(url, handle);
        }
        return { ref, url, handle };
      })
    );

    const textures = new Map<string, TextureHandle>();
    for (const item of resolved) {
      textures.set(item.ref, item.handle);
      textures.set(item.url, item.handle);
    }
    this.textures = textures;

    const root = materializeNode(parsed.root, textures);
    this.stopTweens();
    this.lastTweenTime = null;
    const ui = new UI({
      root,
      layout: this.layoutProvider,
      textMeasurer: this.textMeasurer,
      theme: this.theme,
      width: this.width,
      height: this.height,
      onAction: (action, event) => {
        this.glue.reportCallback({ action, event });
      }
    });
    this.ui = ui;
    ui.resize(this.width, this.height, this.dpr);
    this.syncGlueViewport();
    ui.layout();
    return { root, textures };
  }

  private syncGlueViewport(): void {
    const viewport: Viewport = {
      width: this.width,
      height: this.height,
      dpr: this.dpr
    };
    this.glue.setViewport(viewport);
  }

  private requireUI(): UI {
    if (!this.ui) throw new Error('NDUI.load() must be called before using this method');
    return this.ui;
  }

  resize(width: number, height: number, dpr?: number): void {
    this.width = width;
    this.height = height;
    if (dpr != null) this.dpr = dpr;
    this.syncGlueViewport();
    this.ui?.resize(width, height, this.dpr);
  }

  layout(): void {
    this.ui?.layout();
  }

  render(options: { force?: boolean; time?: number } = {}): boolean {
    if (!this.ui) return false;
    this.advanceTweens(options.time ?? Date.now());
    return this.ui.render(this.glue.backend, options);
  }

  private advanceTweens(time: number): void {
    const previous = this.lastTweenTime;
    this.lastTweenTime = time;
    if (previous == null) {
      if (this.tweenManager.size > 0) this.tweenManager.update(0);
      return;
    }
    if (this.tweenManager.size === 0) return;
    this.tweenManager.update(Math.max(0, time - previous));
  }

  tween(id: string, to: TweenStylePatch, options: TweenOptions = {}): Tween {
    const ui = this.requireUI();
    const resolved = ui.getResolvedStyle(id);
    if (!resolved) throw new Error(`Unknown UINode id: ${id}`);
    const keys = Object.entries(to)
      .filter(([, value]) => value !== undefined)
      .map(([key]) => key);
    const entry: ActiveTween = { id, props: new Set(keys), tween: null as unknown as Tween };
    const tween = createStyleTween(
      id,
      to,
      resolved.style,
      {
        ...options,
        onComplete: () => {
          this.activeTweens.delete(entry);
          options.onComplete?.();
        }
      },
      (patch) => ui.setStyle(id, patch)
    );
    entry.tween = tween;
    for (const active of [...this.activeTweens]) {
      if (active.id !== id) continue;
      if (!keys.some((key) => active.props.has(key))) continue;
      active.tween.stop();
      this.activeTweens.delete(active);
    }
    this.activeTweens.add(entry);
    this.tweenManager.add(tween);
    return tween;
  }

  stopTweens(id?: string): void {
    for (const entry of [...this.activeTweens]) {
      if (id == null || entry.id === id) {
        entry.tween.stop();
        this.activeTweens.delete(entry);
      }
    }
    if (id == null) this.tweenManager.clear();
  }

  invalidate(): void {
    this.ui?.invalidate();
  }

  invalidateRender(): void {
    this.ui?.invalidateRender();
  }

  getTexture(ref: string): TextureHandle | undefined {
    return this.textures.get(ref);
  }

  getNode(id: string): UINode | undefined {
    return this.ui?.getNode(id);
  }

  getRect(id: string): Rect | undefined {
    return this.ui?.getRect(id);
  }

  getState(id: string): UIState | undefined {
    return this.ui?.getState(id);
  }

  getResolvedStyle(id: string): ReturnType<UI['getResolvedStyle']> {
    return this.ui?.getResolvedStyle(id);
  }

  setStyle(id: string, patch: Partial<Style>): void {
    this.requireUI().setStyle(id, patch);
  }

  setStates(id: string, states: UINode['states']): void {
    this.requireUI().setStates(id, states);
  }

  setRole(id: string, role: string | undefined): void {
    this.requireUI().setRole(id, role);
  }

  setText(id: string, text: string): void {
    this.requireUI().setText(id, text);
  }

  setTexture(id: string, texture: UINode['texture'], nineSlice?: UINode['nineSlice']): void {
    this.requireUI().setTexture(id, texture, nineSlice);
  }

  setVisible(id: string, visible: boolean): void {
    this.requireUI().setVisible(id, visible);
  }

  setDisabled(id: string, disabled: boolean): void {
    this.requireUI().setDisabled(id, disabled);
  }

  setSelected(id: string, selected: boolean): void {
    this.requireUI().setSelected(id, selected);
  }

  setTheme(theme: Theme): void {
    this.theme = theme;
    this.ui?.setTheme(theme);
  }

  setPointerCapture(pointerId: number, nodeId: string): void {
    this.requireUI().setPointerCapture(pointerId, nodeId);
  }

  releasePointerCapture(pointerId: number): void {
    this.requireUI().releasePointerCapture(pointerId);
  }

  hitTest(x: number, y: number): UINode | null {
    return this.ui ? this.ui.hitTest(x, y) : null;
  }

  destroy(): void {
    this.unsubscribeInput();
    this.stopTweens();
    this.lastTweenTime = null;
    this.ui = null;
    this.textures.clear();
  }
}

export function createUI(config: NDUIConfig): NDUI {
  return new NDUI(config);
}
