import type {
  AppearanceOverride,
  Dimension,
  EdgesInput,
  Insets,
  LayoutNode,
  Style,
  TextStyle,
  UINode,
  UIState,
  Theme,
  TextureHandle
} from './types.js';

export const ZERO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

export function normalizeInsets(input?: EdgesInput | Insets | number | null): Insets {
  if (input == null) return { ...ZERO_INSETS };
  if (typeof input === 'number') {
    return { top: input, right: input, bottom: input, left: input };
  }
  if (Array.isArray(input)) {
    if (input.length === 2) {
      const [v, h] = input;
      return { top: v, right: h, bottom: v, left: h };
    }
    if (input.length === 4) {
      return { top: input[0], right: input[1], bottom: input[2], left: input[3] };
    }
    throw new Error('Edges array must have 2 or 4 numbers');
  }
  const o = input as Partial<Insets>;
  return { top: o.top ?? 0, right: o.right ?? 0, bottom: o.bottom ?? 0, left: o.left ?? 0 };
}

export function normalizeNineSlice(input?: Insets | number | null): Insets | undefined {
  if (input == null) return undefined;
  return normalizeInsets(input);
}

export function resolveDimension(dim: Dimension | undefined, basis: number): number | undefined {
  if (dim == null || dim === 'auto') return undefined;
  if (typeof dim === 'number') return dim;
  if (typeof dim === 'string' && dim.endsWith('%')) {
    return (parseFloat(dim) / 100) * basis;
  }
  const n = parseFloat(dim);
  return Number.isFinite(n) ? n : undefined;
}

export function resolveTextStyle(style: TextStyle): TextStyle {
  return {
    color: style.color,
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    lineHeight: style.lineHeight,
    textAlign: style.textAlign,
    verticalAlign: style.verticalAlign
  };
}

export interface ResolvedAppearance {
  style: Style;
  texture: TextureHandle | null;
  nineSlice?: Insets;
}

export function stateForNode(
  node: UINode,
  hovered: boolean,
  pressed: boolean,
  selected = false
): UIState {
  if (node.disabled) return 'disabled';
  if (pressed) return 'pressed';
  if (hovered) return 'hover';
  if (selected) return 'selected';
  return 'normal';
}

function applyStyle(target: Style, override: Style): void {
  const src = override as Record<string, unknown>;
  const dst = target as Record<string, unknown>;
  for (const key of Object.keys(src)) {
    if (src[key] !== undefined) dst[key] = src[key];
  }
}

export interface NodeStateFlags {
  hovered?: boolean;
  pressed?: boolean;
  selected?: boolean;
  disabled?: boolean;
}

export function resolveAppearanceWithFlags(
  node: UINode,
  theme: Theme | undefined,
  flags: NodeStateFlags
): ResolvedAppearance {
  const style: Style = {};
  let texture: TextureHandle | null = null;
  let nineSlice: Insets | undefined;

  const apply = (override: AppearanceOverride | undefined) => {
    if (!override) return;
    applyStyle(style, override);
    if ('texture' in override) texture = override.texture ?? null;
    if ('nineSlice' in override) nineSlice = normalizeNineSlice(override.nineSlice);
  };

  if (node.role && theme && theme[node.role]) apply(theme[node.role]);
  if (node.texture !== undefined) texture = node.texture;
  if (node.nineSlice !== undefined) nineSlice = normalizeNineSlice(node.nineSlice);
  if (node.style) applyStyle(style, node.style);
  if (node.states) {
    if (node.states.normal) apply(node.states.normal);
    if (node.selected || flags.selected) apply(node.states.selected);
    if (flags.hovered) apply(node.states.hover);
    if (flags.pressed) apply(node.states.pressed);
    if (node.disabled || flags.disabled) apply(node.states.disabled);
  }

  return { style, texture, nineSlice };
}

export function resolveAppearance(
  node: UINode,
  theme: Theme | undefined,
  state: UIState
): ResolvedAppearance {
  return resolveAppearanceWithFlags(node, theme, {
    hovered: state === 'hover',
    pressed: state === 'pressed',
    selected: state === 'selected',
    disabled: state === 'disabled'
  });
}

export function createLayoutTree(
  uiNode: UINode,
  resolve: (node: UINode) => ResolvedAppearance
): LayoutNode | null {
  const res = resolve(uiNode);
  if (res.style.display === 'none' || uiNode.visible === false) return null;
  const children: LayoutNode[] = [];
  for (const child of uiNode.children ?? []) {
    const built = createLayoutTree(child, resolve);
    if (built) children.push(built);
  }
  return {
    id: uiNode.id,
    style: res.style,
    text: uiNode.text,
    children
  };
}
