import {
  normalizeInsets,
  resolveDimension,
  type Insets,
  type LayoutNode,
  type LayoutProvider,
  type LayoutResult,
  type Rect,
  type Size,
  type Style,
  type TextMeasurer
} from '@ndui/core';

interface LNode {
  id: string;
  style: Style;
  text?: string;
  children: LNode[];
  w: number;
  h: number;
  x: number;
  y: number;
}

interface FlexItem {
  node: LNode;
  margin: Insets;
  mMainStart: number;
  mMainEnd: number;
  mCrossStart: number;
  mCrossEnd: number;
  rawBaseMain: number;
  baseMain: number;
  baseCross: number;
  minMain?: number;
  maxMain?: number;
  minCross?: number;
  maxCross?: number;
  grow: number;
  shrink: number;
  crossAuto: boolean;
  alignSelf: string;
  finalMain: number;
  finalCross: number;
}

interface FlexLine {
  items: FlexItem[];
  crossSize: number;
  mainUsed: number;
}

function toLNode(node: LayoutNode): LNode {
  return {
    id: node.id,
    style: node.style ?? {},
    text: node.text,
    children: (node.children ?? []).map(toLNode),
    w: 0,
    h: 0,
    x: 0,
    y: 0
  };
}

function isRowDir(dir: string): boolean {
  return dir === 'row' || dir === 'row-reverse';
}

function isReverseDir(dir: string): boolean {
  return dir === 'row-reverse' || dir === 'column-reverse';
}

export class FlexLayout {
  private readonly measureCache = new Map<string, { width: number; height: number }>();

  constructor(private readonly measure: TextMeasurer) {}

  compute(rootNode: LayoutNode, viewport: Size): LayoutResult {
    const root = toLNode(rootNode);
    const rootStyle = root.style;
    const explicitW = resolveDimension(rootStyle.width, viewport.width);
    const explicitH = resolveDimension(rootStyle.height, viewport.height);
    const rootW = explicitW ?? viewport.width;
    const rootH = explicitH ?? viewport.height;
    this.layoutItem(root, viewport.width, viewport.height, rootW, rootH);
    const rects: Record<string, Rect> = {};
    this.absolutize(root, 0, 0, rects);
    return { rects };
  }

  private measureText(node: LNode, maxWidth?: number): { width: number; height: number } {
    const key = `${node.id}|${maxWidth == null ? '' : maxWidth.toFixed(2)}`;
    let cached = this.measureCache.get(key);
    if (!cached) {
      cached = this.measure.measure(node.text ?? '', node.style, maxWidth);
      this.measureCache.set(key, cached);
    }
    return cached;
  }

  private intrinsicSize(
    node: LNode,
    cbW: number,
    cbH: number,
    constrainedW?: number
  ): { w: number; h: number } {
    const style = node.style;
    const p = normalizeInsets(style.padding);
    let w = resolveDimension(style.width, cbW);
    let h = resolveDimension(style.height, cbH);
    if (w == null && constrainedW != null) w = constrainedW;

    if (node.children.length === 0) {
      if (node.text != null && node.text.length > 0) {
        const maxW = w != null ? Math.max(0, w - p.left - p.right) : undefined;
        const m = this.measureText(node, maxW);
        if (w == null) w = m.width + p.left + p.right;
        if (h == null) h = m.height + p.top + p.bottom;
      }
      w ??= p.left + p.right;
      h ??= p.top + p.bottom;
      return { w, h };
    }

    const display = style.display ?? 'flex';
    const flowChildren = node.children.filter(
      (c) => c.style.display !== 'none' && c.style.position !== 'absolute'
    );
    const childCbW = w != null ? Math.max(0, w - p.left - p.right) : cbW;
    const childCbH = h != null ? Math.max(0, h - p.top - p.bottom) : cbH;

    if (display === 'block' || display === 'flex') {
      const gap = style.gap ?? 0;
      const rowGap = style.rowGap ?? gap;
      const columnGap = style.columnGap ?? gap;
      const dir = style.flexDirection ?? 'row';
      const row = isRowDir(dir);
      let contentW = 0;
      let contentH = 0;
      let count = 0;
      if (display === 'block') {
        for (const child of flowChildren) {
          const cs = this.intrinsicSize(child, childCbW, childCbH);
          const cm = normalizeInsets(child.style.margin);
          contentW = Math.max(contentW, cs.w + cm.left + cm.right);
          contentH += cs.h + cm.top + cm.bottom;
        }
      } else if (row) {
        const wrap = style.flexWrap ?? 'nowrap';
        if (wrap !== 'nowrap' && flowChildren.length > 0) {
          const availW = w != null ? Math.max(0, w - p.left - p.right) : cbW;
          let lineWidth = 0;
          let lineHeight = 0;
          let totalHeight = 0;
          let maxLineWidth = 0;
          let hasItem = false;
          for (const child of flowChildren) {
            const cs = this.intrinsicSize(child, childCbW, childCbH);
            const cm = normalizeInsets(child.style.margin);
            const outerW = cs.w + cm.left + cm.right;
            const outerH = cs.h + cm.top + cm.bottom;
            const gap = hasItem ? columnGap : 0;
            if (hasItem && lineWidth + gap + outerW > availW + 0.001) {
              totalHeight += lineHeight + rowGap;
              maxLineWidth = Math.max(maxLineWidth, lineWidth);
              lineWidth = outerW;
              lineHeight = outerH;
            } else {
              lineWidth += gap + outerW;
              lineHeight = Math.max(lineHeight, outerH);
              hasItem = true;
            }
          }
          if (hasItem) {
            totalHeight += lineHeight;
            maxLineWidth = Math.max(maxLineWidth, lineWidth);
          }
          contentW = maxLineWidth;
          contentH = totalHeight;
        } else {
          for (const child of flowChildren) {
            const cs = this.intrinsicSize(child, childCbW, childCbH);
            const cm = normalizeInsets(child.style.margin);
            contentW += cs.w + cm.left + cm.right;
            contentH = Math.max(contentH, cs.h + cm.top + cm.bottom);
            count++;
          }
          if (count > 1) contentW += columnGap * (count - 1);
        }
      } else {
        for (const child of flowChildren) {
          const cs = this.intrinsicSize(child, childCbW, childCbH);
          const cm = normalizeInsets(child.style.margin);
          contentH += cs.h + cm.top + cm.bottom;
          contentW = Math.max(contentW, cs.w + cm.left + cm.right);
          count++;
        }
        if (count > 1) contentH += rowGap * (count - 1);
      }
      w ??= contentW + p.left + p.right;
      h ??= contentH + p.top + p.bottom;
      return { w, h };
    }

    if (w == null || h == null) {
      w ??= p.left + p.right;
      h ??= p.top + p.bottom;
    }
    return { w, h };
  }

  private clampSize(
    value: number,
    style: Style,
    axis: 'width' | 'height',
    cbW: number,
    cbH: number
  ): number {
    const basis = axis === 'width' ? cbW : cbH;
    const min = resolveDimension(axis === 'width' ? style.minWidth : style.minHeight, basis);
    const max = resolveDimension(axis === 'width' ? style.maxWidth : style.maxHeight, basis);
    let out = value;
    if (min != null) out = Math.max(out, min);
    if (max != null) out = Math.min(out, max);
    return out;
  }

  private layoutItem(
    node: LNode,
    cbW: number,
    cbH: number,
    forcedW?: number,
    forcedH?: number
  ): { w: number; h: number } {
    const style = node.style;
    if (style.display === 'none') {
      this.zeroSubtree(node);
      return { w: 0, h: 0 };
    }

    const p = normalizeInsets(style.padding);
    const styleW = resolveDimension(style.width, cbW);
    const styleH = resolveDimension(style.height, cbH);
    let w = forcedW ?? styleW;
    let h = forcedH ?? styleH;

    if (w == null || h == null) {
      const intrinsic = this.intrinsicSize(node, cbW, cbH);
      if (w == null) w = intrinsic.w;
      if (h == null) h = intrinsic.h;
    }
    w = this.clampSize(w, style, 'width', cbW, cbH);
    h = this.clampSize(h, style, 'height', cbW, cbH);

    const isLeaf = node.children.length === 0;
    if (isLeaf) {
      const explicitH = forcedH ?? styleH;
      if (node.text && node.text.length > 0 && explicitH == null) {
        const maxTextW = Math.max(0, w - p.left - p.right);
        const m = this.measureText(node, maxTextW);
        h = this.clampSize(m.height + p.top + p.bottom, style, 'height', cbW, cbH);
      }
      node.w = w;
      node.h = h;
      node.x = 0;
      node.y = 0;
      return { w, h };
    }

    const innerW = Math.max(0, w - p.left - p.right);
    const innerH = Math.max(0, h - p.top - p.bottom);
    const display = style.display ?? 'flex';
    if (display === 'grid') {
      throw new Error('display:grid requires @ndui/layout-taffy');
    }
    if (display === 'block') {
      this.layoutBlockChildren(node, innerW, innerH);
    } else {
      this.layoutFlexChildren(node, innerW, innerH);
    }
    this.layoutAbsoluteChildren(node, w, h);
    node.w = w;
    node.h = h;
    node.x = 0;
    node.y = 0;
    return { w, h };
  }

  private layoutBlockChildren(node: LNode, innerW: number, innerH: number): void {
    const p = normalizeInsets(node.style.padding);
    let cursor = 0;
    for (const child of node.children) {
      const cs = child.style;
      if (cs.display === 'none' || cs.position === 'absolute') continue;
      const cm = normalizeInsets(cs.margin);
      const styleW = resolveDimension(cs.width, innerW);
      const forcedW = styleW != null ? styleW : Math.max(0, innerW - cm.left - cm.right);
      const size = this.layoutItem(child, innerW, innerH, forcedW, undefined);
      child.x = p.left + cm.left;
      child.y = p.top + cursor + cm.top;
      cursor += cm.top + size.h + cm.bottom;
    }
  }

  private layoutFlexChildren(node: LNode, innerW: number, innerH: number): void {
    const style = node.style;
    const p = normalizeInsets(style.padding);
    const dir = style.flexDirection ?? 'row';
    const row = isRowDir(dir);
    const reverse = isReverseDir(dir);
    const wrap = style.flexWrap ?? 'nowrap';
    const isWrap = wrap !== 'nowrap';
    const wrapReverse = wrap === 'wrap-reverse';
    const justifyContent = style.justifyContent ?? 'flex-start';
    const alignItems = style.alignItems ?? 'stretch';
    const alignContent = style.alignContent ?? 'flex-start';
    const gap = style.gap ?? 0;
    const mainGap = row ? (style.columnGap ?? gap) : (style.rowGap ?? gap);
    const crossGap = row ? (style.rowGap ?? gap) : (style.columnGap ?? gap);
    const mainAvail = row ? innerW : innerH;
    const crossAvail = row ? innerH : innerW;

    const children = node.children.filter(
      (c) => c.style.display !== 'none' && c.style.position !== 'absolute'
    );
    if (children.length === 0) return;

    const items: FlexItem[] = children.map((child) => {
      const cs = child.style;
      const margin = normalizeInsets(cs.margin);
      let mMainStart: number;
      let mMainEnd: number;
      let mCrossStart: number;
      let mCrossEnd: number;
      if (row) {
        mMainStart = reverse ? margin.right : margin.left;
        mMainEnd = reverse ? margin.left : margin.right;
        mCrossStart = margin.top;
        mCrossEnd = margin.bottom;
      } else {
        mMainStart = reverse ? margin.bottom : margin.top;
        mMainEnd = reverse ? margin.top : margin.bottom;
        mCrossStart = margin.left;
        mCrossEnd = margin.right;
      }

      let basis: number | undefined;
      if (cs.flexBasis != null && cs.flexBasis !== 'auto') {
        basis = resolveDimension(cs.flexBasis, mainAvail);
      }
      const mainDim = row
        ? resolveDimension(cs.width, innerW)
        : resolveDimension(cs.height, innerH);
      if (basis == null) basis = mainDim;

      const crossDim = row
        ? resolveDimension(cs.height, innerH)
        : resolveDimension(cs.width, innerW);
      const crossAuto = crossDim == null;
      const alignSelf =
        cs.alignSelf && cs.alignSelf !== 'auto' ? cs.alignSelf : alignItems;

      let constrainedW: number | undefined;
      if (!row && crossAuto && alignSelf === 'stretch') {
        constrainedW = Math.max(0, crossAvail - mCrossStart - mCrossEnd);
      }

      let intrinsic: { w: number; h: number } | undefined;
      if (basis == null || crossDim == null) {
        intrinsic = this.intrinsicSize(child, innerW, innerH, constrainedW);
        if (basis == null) basis = row ? intrinsic.w : intrinsic.h;
      }

      const rawBaseMain = basis ?? 0;
      let baseMain = rawBaseMain;
      const minMain = resolveDimension(row ? cs.minWidth : cs.minHeight, mainAvail);
      const maxMain = resolveDimension(row ? cs.maxWidth : cs.maxHeight, mainAvail);
      if (minMain != null) baseMain = Math.max(baseMain, minMain);
      if (maxMain != null) baseMain = Math.min(baseMain, maxMain);

      let baseCross = crossDim ?? (intrinsic ? (row ? intrinsic.h : intrinsic.w) : 0);
      const minCross = resolveDimension(row ? cs.minHeight : cs.minWidth, crossAvail);
      const maxCross = resolveDimension(row ? cs.maxHeight : cs.maxWidth, crossAvail);
      if (minCross != null) baseCross = Math.max(baseCross, minCross);
      if (maxCross != null) baseCross = Math.min(baseCross, maxCross);

      return {
        node: child,
        margin,
        mMainStart,
        mMainEnd,
        mCrossStart,
        mCrossEnd,
        rawBaseMain,
        baseMain,
        baseCross,
        minMain,
        maxMain,
        minCross,
        maxCross,
        grow: cs.flexGrow ?? 0,
        shrink: cs.flexShrink ?? 1,
        crossAuto,
        alignSelf,
        finalMain: baseMain,
        finalCross: baseCross
      };
    });

    const lines: FlexItem[][] = [];
    if (!isWrap) {
      lines.push(items);
    } else {
      let current: FlexItem[] = [];
      let used = 0;
      for (const item of items) {
        const outer = item.baseMain + item.mMainStart + item.mMainEnd;
        const gapAdd = current.length > 0 ? mainGap : 0;
        if (current.length > 0 && used + gapAdd + outer > mainAvail + 0.0001) {
          lines.push(current);
          current = [];
          used = 0;
        }
        current.push(item);
        used += (current.length > 1 ? mainGap : 0) + outer;
      }
      if (current.length > 0) lines.push(current);
    }

    const flexLines: FlexLine[] = lines.map((lineItems) => {
      this.resolveMainSizes(lineItems, mainAvail, mainGap);

      if (row) {
        for (const item of lineItems) {
          if (!item.crossAuto) continue;
          const intrinsic = this.intrinsicSize(item.node, innerW, innerH, item.finalMain);
          let bc = intrinsic.h;
          if (item.minCross != null) bc = Math.max(bc, item.minCross);
          if (item.maxCross != null) bc = Math.min(bc, item.maxCross);
          item.baseCross = bc;
        }
      }

      let contentCross = 0;
      for (const item of lineItems) {
        contentCross = Math.max(
          contentCross,
          item.baseCross + item.mCrossStart + item.mCrossEnd
        );
      }
      let lineCross = isWrap ? contentCross : crossAvail;

      const layoutLineItems = (): number => {
        let maxActual = 0;
        for (const item of lineItems) {
          const child = item.node;
          const forcedCross =
            item.alignSelf === 'stretch' && item.crossAuto
              ? Math.max(0, lineCross - item.mCrossStart - item.mCrossEnd)
              : !item.crossAuto
                ? item.baseCross
                : undefined;
          const res = row
            ? this.layoutItem(child, innerW, innerH, item.finalMain, forcedCross)
            : this.layoutItem(child, innerW, innerH, forcedCross, item.finalMain);
          item.finalCross = row ? res.h : res.w;
          maxActual = Math.max(maxActual, item.finalCross + item.mCrossStart + item.mCrossEnd);
        }
        return maxActual;
      };

      const actualCross = layoutLineItems();
      if (actualCross > lineCross + 0.0001) {
        lineCross = actualCross;
        layoutLineItems();
      }

      let mainUsed = 0;
      for (let i = 0; i < lineItems.length; i++) {
        const item = lineItems[i];
        mainUsed += item.finalMain + item.mMainStart + item.mMainEnd;
        if (i > 0) mainUsed += mainGap;
      }
      return { items: lineItems, crossSize: lineCross, mainUsed };
    });

    let totalCross = 0;
    for (let i = 0; i < flexLines.length; i++) {
      totalCross += flexLines[i].crossSize;
      if (i > 0) totalCross += crossGap;
    }
    const freeCross = crossAvail - totalCross;
    if (alignContent === 'stretch' && freeCross > 0) {
      const extra = freeCross / flexLines.length;
      for (const line of flexLines) line.crossSize += extra;
    }

    let lineOffset = 0;
    let lineGapExtra = 0;
    if (alignContent === 'flex-end') {
      lineOffset = Math.max(0, freeCross);
    } else if (alignContent === 'center') {
      lineOffset = Math.max(0, freeCross) / 2;
    } else if (alignContent === 'space-between') {
      lineGapExtra = flexLines.length > 1 ? freeCross / (flexLines.length - 1) : 0;
    } else if (alignContent === 'space-around') {
      const unit = freeCross / flexLines.length;
      lineOffset = unit / 2;
      lineGapExtra = unit;
    } else if (alignContent === 'space-evenly') {
      const unit = freeCross / (flexLines.length + 1);
      lineOffset = unit;
      lineGapExtra = unit;
    }

    for (let li = 0; li < flexLines.length; li++) {
      const line = flexLines[li];
      const lineCrossSize = line.crossSize;
      const lineCrossPos = wrapReverse
        ? crossAvail - lineOffset - lineCrossSize
        : lineOffset;

      const freeMain = mainAvail - line.mainUsed;
      let justifyStart = 0;
      let justifyGapExtra = 0;
      const n = line.items.length;
      if (justifyContent === 'flex-end') {
        justifyStart = freeMain;
      } else if (justifyContent === 'center') {
        justifyStart = freeMain / 2;
      } else if (justifyContent === 'space-between') {
        justifyGapExtra = n > 1 ? freeMain / (n - 1) : 0;
      } else if (justifyContent === 'space-around') {
        const unit = freeMain / n;
        justifyStart = unit / 2;
        justifyGapExtra = unit;
      } else if (justifyContent === 'space-evenly') {
        const unit = freeMain / (n + 1);
        justifyStart = unit;
        justifyGapExtra = unit;
      }

      let mainCursor = justifyStart;
      for (const item of line.items) {
        const itemMainPos = mainCursor + item.mMainStart;
        const mainCoord = reverse
          ? mainAvail - (itemMainPos + item.finalMain)
          : itemMainPos;

        const outerCross = item.finalCross + item.mCrossStart + item.mCrossEnd;
        let crossCoord: number;
        if (item.alignSelf === 'flex-end') {
          crossCoord = lineCrossSize - outerCross;
        } else if (item.alignSelf === 'center') {
          crossCoord = (lineCrossSize - outerCross) / 2;
        } else {
          crossCoord = 0;
        }
        crossCoord += item.mCrossStart;

        const child = item.node;
        if (row) {
          child.x = p.left + mainCoord;
          child.y = p.top + lineCrossPos + crossCoord;
        } else {
          child.y = p.top + mainCoord;
          child.x = p.left + lineCrossPos + crossCoord;
        }

        mainCursor +=
          item.mMainStart + item.finalMain + item.mMainEnd + mainGap + justifyGapExtra;
      }

      lineOffset += lineCrossSize + crossGap + lineGapExtra;
    }
  }

  private resolveMainSizes(items: FlexItem[], mainAvail: number, mainGap: number): void {
    const n = items.length;
    const gapTotal = n > 1 ? mainGap * (n - 1) : 0;
    const marginTotal = items.reduce((s, it) => s + it.mMainStart + it.mMainEnd, 0);
    const hypothetical = items.map((it) => it.baseMain);
    let hypoSum = gapTotal + marginTotal;
    for (const h of hypothetical) hypoSum += h;

    const growing = hypoSum < mainAvail - 0.0001;
    const shrinking = hypoSum > mainAvail + 0.0001;
    if (!growing && !shrinking) {
      for (let i = 0; i < n; i++) items[i].finalMain = hypothetical[i];
      return;
    }

    const sizes = items.map((it) => it.rawBaseMain);
    const frozen = new Array<boolean>(n).fill(false);
    for (let i = 0; i < n; i++) {
      const item = items[i];
      const cannotFlex = growing
        ? item.grow <= 0
        : item.shrink <= 0 || item.rawBaseMain <= 0;
      if (cannotFlex) {
        frozen[i] = true;
        sizes[i] = hypothetical[i];
      }
    }

    const clampItem = (item: FlexItem, value: number): { value: number; clamped: boolean } => {
      let out = value;
      let clamped = false;
      const min = item.minMain ?? 0;
      if (out < min) {
        out = min;
        clamped = true;
      }
      if (item.maxMain != null && out > item.maxMain) {
        out = item.maxMain;
        clamped = true;
      }
      return { value: out, clamped };
    };

    for (let iter = 0; iter < 16; iter++) {
      let used = gapTotal + marginTotal;
      for (let i = 0; i < n; i++) {
        used += frozen[i] ? sizes[i] : items[i].rawBaseMain;
      }
      const free = mainAvail - used;
      if (growing && free <= 0.0001) break;
      if (shrinking && free >= -0.0001) break;

      let weightSum = 0;
      const weights = new Array<number>(n).fill(0);
      for (let i = 0; i < n; i++) {
        if (frozen[i]) continue;
        const item = items[i];
        if (growing) {
          weights[i] = item.grow;
        } else {
          weights[i] = item.shrink * Math.max(0, item.rawBaseMain);
        }
        weightSum += weights[i];
      }
      if (weightSum <= 0) break;

      let violated = false;
      for (let i = 0; i < n; i++) {
        if (frozen[i] || weights[i] <= 0) continue;
        const item = items[i];
        const target = item.rawBaseMain + (free * weights[i]) / weightSum;
        const clamped = clampItem(item, target);
        sizes[i] = clamped.value;
        if (clamped.clamped) {
          frozen[i] = true;
          violated = true;
        }
      }
      if (!violated) break;
    }

    for (let i = 0; i < n; i++) {
      let value = sizes[i];
      const item = items[i];
      const clamped = clampItem(item, value);
      value = clamped.value;
      if (!frozen[i]) value = sizes[i];
      item.finalMain = value;
    }
  }

  private layoutAbsoluteChildren(node: LNode, parentW: number, parentH: number): void {
    for (const child of node.children) {
      const cs = child.style;
      if (cs.display === 'none' || cs.position !== 'absolute') continue;
      const m = normalizeInsets(cs.margin);
      const left = resolveDimension(cs.left, parentW);
      const right = resolveDimension(cs.right, parentW);
      const top = resolveDimension(cs.top, parentH);
      const bottom = resolveDimension(cs.bottom, parentH);
      const styleW = resolveDimension(cs.width, parentW);
      const styleH = resolveDimension(cs.height, parentH);
      let w = styleW;
      let h = styleH;
      if (w == null && left != null && right != null) {
        w = Math.max(0, parentW - left - right - m.left - m.right);
      }
      if (h == null && top != null && bottom != null) {
        h = Math.max(0, parentH - top - bottom - m.top - m.bottom);
      }
      const size = this.layoutItem(child, parentW, parentH, w, h);
      let x: number;
      if (left != null) x = left + m.left;
      else if (right != null) x = parentW - right - size.w - m.right;
      else x = m.left;
      let y: number;
      if (top != null) y = top + m.top;
      else if (bottom != null) y = parentH - bottom - size.h - m.bottom;
      else y = m.top;
      child.x = x;
      child.y = y;
    }
  }

  private zeroSubtree(node: LNode): void {
    node.w = 0;
    node.h = 0;
    for (const child of node.children) this.zeroSubtree(child);
  }

  private absolutize(node: LNode, originX: number, originY: number, rects: Record<string, Rect>): void {
    if (node.style.display === 'none') {
      this.recordZero(node, rects);
      return;
    }
    const x = originX + node.x;
    const y = originY + node.y;
    rects[node.id] = { x, y, width: node.w, height: node.h };
    for (const child of node.children) this.absolutize(child, x, y, rects);
  }

  private recordZero(node: LNode, rects: Record<string, Rect>): void {
    rects[node.id] = { x: 0, y: 0, width: 0, height: 0 };
    for (const child of node.children) this.recordZero(child, rects);
  }
}

export function createFlexLayoutProvider(): LayoutProvider {
  return {
    name: 'flex-js',
    computeLayout(root: LayoutNode, viewport: Size, measure: TextMeasurer): LayoutResult {
      return new FlexLayout(measure).compute(root, viewport);
    }
  };
}
