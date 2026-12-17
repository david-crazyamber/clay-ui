import {
  normalizeInsets,
  type LayoutNode,
  type LayoutProvider,
  type LayoutResult,
  type Rect,
  type Size,
  type Style,
  type TextMeasurer
} from '@ndui/core';

// TaffyJS exposes the same high-level API from @taffyjs/wasm and @taffyjs/node.
// The adapter only relies on the enum/runtime shape below so callers decide the runtime.
export interface TaffyRuntime {
  TaffyTree: new () => any;
  Display: any;
  BoxSizing: any;
  FlexDirection: any;
  FlexWrap: any;
  AlignItems: any;
  AlignContent: any;
  Position: any;
  Overflow: any;
  Dimension: any;
}

function mapDisplay(runtime: TaffyRuntime, value: Style['display']): any {
  switch (value) {
    case 'block':
      return runtime.Display.Block;
    case 'grid':
      return runtime.Display.Grid;
    case 'none':
      return runtime.Display.None;
    case 'flex':
    default:
      return runtime.Display.Flex;
  }
}

function mapFlexDirection(runtime: TaffyRuntime, value: Style['flexDirection']): any {
  switch (value) {
    case 'column':
      return runtime.FlexDirection.Column;
    case 'row-reverse':
      return runtime.FlexDirection.RowReverse;
    case 'column-reverse':
      return runtime.FlexDirection.ColumnReverse;
    case 'row':
    default:
      return runtime.FlexDirection.Row;
  }
}

function mapFlexWrap(runtime: TaffyRuntime, value: Style['flexWrap']): any {
  switch (value) {
    case 'wrap':
      return runtime.FlexWrap.Wrap;
    case 'wrap-reverse':
      return runtime.FlexWrap.WrapReverse;
    default:
      return runtime.FlexWrap.NoWrap;
  }
}

function mapAlignItems(runtime: TaffyRuntime, value: string | undefined): any {
  switch (value) {
    case 'flex-start':
      return runtime.AlignItems.FlexStart;
    case 'flex-end':
      return runtime.AlignItems.FlexEnd;
    case 'center':
      return runtime.AlignItems.Center;
    case 'stretch':
    default:
      return runtime.AlignItems.Stretch;
  }
}

function mapAlignContent(runtime: TaffyRuntime, value: string | undefined): any {
  switch (value) {
    case 'flex-end':
      return runtime.AlignContent.FlexEnd;
    case 'center':
      return runtime.AlignContent.Center;
    case 'stretch':
      return runtime.AlignContent.Stretch;
    case 'space-between':
      return runtime.AlignContent.SpaceBetween;
    case 'space-around':
      return runtime.AlignContent.SpaceAround;
    case 'space-evenly':
      return runtime.AlignContent.SpaceEvenly;
    case 'flex-start':
    default:
      return runtime.AlignContent.FlexStart;
  }
}

function mapSizingDimension(runtime: TaffyRuntime, dim: Style['width']): any {
  if (dim == null || dim === 'auto') return undefined;
  if (typeof dim === 'number') return dim;
  if (dim.endsWith('%')) return runtime.Dimension.Percent(parseFloat(dim));
  return parseFloat(dim);
}

function mapAutoDimension(runtime: TaffyRuntime, dim: Style['minWidth']): any {
  if (dim == null) return undefined;
  if (dim === 'auto') return runtime.Dimension.Auto;
  if (typeof dim === 'number') return dim;
  if (dim.endsWith('%')) return runtime.Dimension.Percent(parseFloat(dim));
  return parseFloat(dim);
}

function mapBasis(runtime: TaffyRuntime, dim: Style['flexBasis']): any {
  if (dim == null) return undefined;
  if (dim === 'auto') return runtime.Dimension.Auto;
  if (typeof dim === 'number') return dim;
  if (dim.endsWith('%')) return runtime.Dimension.Percent(parseFloat(dim));
  return parseFloat(dim);
}

function mapStyle(runtime: TaffyRuntime, style: Style): Record<string, unknown> {
  const padding = normalizeInsets(style.padding);
  const margin = normalizeInsets(style.margin);
  const gap = style.gap ?? 0;
  const overflow =
    style.overflow === 'hidden' ? runtime.Overflow.Hidden : runtime.Overflow.Visible;

  const input: Record<string, any> = {
    boxSizing: runtime.BoxSizing.BorderBox,
    display: mapDisplay(runtime, style.display ?? 'flex'),
    position: style.position === 'absolute' ? runtime.Position.Absolute : runtime.Position.Relative,
    flexDirection: mapFlexDirection(runtime, style.flexDirection),
    flexWrap: mapFlexWrap(runtime, style.flexWrap),
    alignItems: mapAlignItems(runtime, style.alignItems ?? 'stretch'),
    alignContent: mapAlignContent(runtime, style.alignContent ?? 'flex-start'),
    justifyContent: mapAlignContent(runtime, style.justifyContent ?? 'flex-start'),
    flexGrow: style.flexGrow ?? 0,
    flexShrink: style.flexShrink ?? 1,
    padding: {
      left: padding.left,
      right: padding.right,
      top: padding.top,
      bottom: padding.bottom
    },
    margin: {
      left: margin.left,
      right: margin.right,
      top: margin.top,
      bottom: margin.bottom
    },
    gap: {
      width: style.columnGap ?? gap,
      height: style.rowGap ?? gap
    },
    overflow: { x: overflow, y: overflow }
  };

  if (style.flexBasis !== undefined) input.flexBasis = mapBasis(runtime, style.flexBasis);
  if (style.alignSelf && style.alignSelf !== 'auto') {
    input.alignSelf = mapAlignItems(runtime, style.alignSelf);
  }

  const size: Record<string, unknown> = {};
  const width = mapSizingDimension(runtime, style.width);
  const height = mapSizingDimension(runtime, style.height);
  if (width !== undefined) size.width = width;
  if (height !== undefined) size.height = height;
  if (Object.keys(size).length) input.size = size;

  const minSize: Record<string, unknown> = {};
  const minWidth = mapAutoDimension(runtime, style.minWidth);
  const minHeight = mapAutoDimension(runtime, style.minHeight);
  if (minWidth !== undefined) minSize.width = minWidth;
  if (minHeight !== undefined) minSize.height = minHeight;
  if (Object.keys(minSize).length) input.minSize = minSize;

  const maxSize: Record<string, unknown> = {};
  const maxWidth = mapAutoDimension(runtime, style.maxWidth);
  const maxHeight = mapAutoDimension(runtime, style.maxHeight);
  if (maxWidth !== undefined) maxSize.width = maxWidth;
  if (maxHeight !== undefined) maxSize.height = maxHeight;
  if (Object.keys(maxSize).length) input.maxSize = maxSize;

  const inset: Record<string, unknown> = {};
  const left = mapAutoDimension(runtime, style.left);
  const right = mapAutoDimension(runtime, style.right);
  const top = mapAutoDimension(runtime, style.top);
  const bottom = mapAutoDimension(runtime, style.bottom);
  if (left !== undefined) inset.left = left;
  if (right !== undefined) inset.right = right;
  if (top !== undefined) inset.top = top;
  if (bottom !== undefined) inset.bottom = bottom;
  if (Object.keys(inset).length) input.inset = inset;

  return input;
}

function layoutWithTaffy(
  runtime: TaffyRuntime,
  root: LayoutNode,
  viewport: Size,
  measure: TextMeasurer
): LayoutResult {
  const tree = new runtime.TaffyTree();
  if (typeof tree.disableRounding === 'function') tree.disableRounding();
  const nodeIds = new Map<LayoutNode, any>();

  const build = (node: LayoutNode): any => {
    const styleInput = mapStyle(runtime, node.style ?? {});
    const children = (node.children ?? []).map((child) => build(child));
    let id: any;
    const isTextLeaf = children.length === 0 && node.text != null && node.text.length > 0;
    if (children.length === 0) {
      id = isTextLeaf
        ? tree.newLeafWithContext({ text: node.text, style: node.style }, styleInput)
        : tree.newLeaf(styleInput);
    } else {
      id = tree.newWithChildren(children, styleInput);
    }
    if (isTextLeaf) {
      const text = node.text as string;
      const textStyle = node.style ?? {};
      tree.setMeasure(id, (args: any) => {
        const known = args.knownDimensions;
        let maxWidth: number | undefined = known?.width ?? undefined;
        if (maxWidth == null && args.availableSpace?.width?.kind === 0) {
          maxWidth = args.availableSpace.width.value;
        }
        const m = measure.measure(text, textStyle, maxWidth);
        return {
          width: known?.width ?? m.width,
          height: known?.height ?? m.height
        };
      });
    }
    nodeIds.set(node, id);
    return id;
  };

  const rootId = build(root);
  tree.computeLayout({
    root: rootId,
    availableSpace: { width: viewport.width, height: viewport.height }
  });

  const rects: Record<string, Rect> = {};
  const collect = (node: LayoutNode, originX: number, originY: number): void => {
    const id = nodeIds.get(node);
    const layout = tree.getLayout(id);
    const x = originX + layout.location.x;
    const y = originY + layout.location.y;
    const width = layout.size.width;
    const height = layout.size.height;
    rects[node.id] = { x, y, width, height };
    for (const child of node.children ?? []) collect(child, x, y);
  };
  collect(root, 0, 0);
  return { rects };
}

export function createTaffyLayoutProvider(runtime: TaffyRuntime): LayoutProvider {
  return {
    name: 'taffy',
    computeLayout(root: LayoutNode, viewport: Size, measure: TextMeasurer): LayoutResult {
      return layoutWithTaffy(runtime, root, viewport, measure);
    }
  };
}
