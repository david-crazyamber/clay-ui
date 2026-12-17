import {
  defaultLineHeight,
  wrapLines,
  type TextMeasureResult,
  type TextMeasurer,
  type TextStyle
} from '@ndui/core';

export interface CanvasTextOptions {
  measureContext?: CanvasRenderingContext2D;
  createCanvas?: (width: number, height: number) => HTMLCanvasElement;
  fontFamily?: string;
  scale?: number;
  maxCacheSize?: number;
}

export interface RasterizedText {
  key: string;
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  lines: string[];
  scale: number;
}

const DEFAULT_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function fontString(style: TextStyle, fallbackFamily: string): string {
  const weight = style.fontWeight ?? 400;
  const size = style.fontSize ?? 14;
  const family = style.fontFamily ?? fallbackFamily;
  return `${weight} ${size}px ${family}`;
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return canvas;
}

function resolveCanvasFactory(options: CanvasTextOptions): (width: number, height: number) => HTMLCanvasElement {
  if (options.createCanvas) return options.createCanvas;
  if (typeof document === 'undefined') {
    throw new Error('Canvas text requires a DOM canvas or an explicit createCanvas function');
  }
  return createCanvas;
}

function defaultMeasureContext(factory: (width: number, height: number) => HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = factory(1, 1).getContext('2d');
  if (!ctx) throw new Error('2D canvas context is unavailable');
  return ctx;
}

export class CanvasTextMeasurer implements TextMeasurer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly family: string;

  private readonly createCanvasFn: (width: number, height: number) => HTMLCanvasElement;

  constructor(options: CanvasTextOptions = {}) {
    this.createCanvasFn = resolveCanvasFactory(options);
    this.ctx = options.measureContext ?? defaultMeasureContext(this.createCanvasFn);
    this.family = options.fontFamily ?? DEFAULT_FONT;
  }

  measure(text: string, style: TextStyle, maxWidth?: number): TextMeasureResult {
    const ctx = this.ctx;
    ctx.font = fontString(style, this.family);
    const lineHeight = defaultLineHeight(style);
    const wrapped = wrapLines(text, maxWidth, (line) => ctx.measureText(line).width);
    return {
      width: wrapped.width,
      height: wrapped.height * lineHeight,
      lines: wrapped.lines
    };
  }
}

export class CanvasTextRasterizer {
  private readonly measurer: CanvasTextMeasurer;
  private readonly family: string;
  private readonly scale: number;
  private readonly maxCacheSize: number;
  private readonly createCanvasFn: (width: number, height: number) => HTMLCanvasElement;
  private readonly cache = new Map<string, RasterizedText>();

  constructor(options: CanvasTextOptions = {}) {
    this.measurer = new CanvasTextMeasurer(options);
    this.family = options.fontFamily ?? DEFAULT_FONT;
    this.scale = options.scale ?? 2;
    this.maxCacheSize = options.maxCacheSize ?? 256;
    this.createCanvasFn = resolveCanvasFactory(options);
  }

  measure(text: string, style: TextStyle, maxWidth?: number): TextMeasureResult {
    return this.measurer.measure(text, style, maxWidth);
  }

  rasterize(text: string, style: TextStyle, maxWidth?: number): RasterizedText {
    const key = this.keyFor(text, style, maxWidth);
    const cached = this.cache.get(key);
    if (cached) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return cached;
    }
    const measured = this.measurer.measure(text, style, maxWidth);
    const lines = measured.lines ?? text.split('\n');
    const lineHeight = defaultLineHeight(style);
    const scale = this.scale;
    const logicalWidth = Math.max(1, Math.ceil(measured.width));
    const logicalHeight = Math.max(1, Math.ceil(lines.length * lineHeight));
    const canvas = this.createCanvasFn(logicalWidth * scale, logicalHeight * scale);
    canvas.width = Math.max(1, Math.ceil(logicalWidth * scale));
    canvas.height = Math.max(1, Math.ceil(logicalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context is unavailable');
    ctx.scale(scale, scale);
    ctx.font = fontString(style, this.family);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], 0, i * lineHeight + lineHeight / 2);
    }
    const result: RasterizedText = {
      key,
      canvas,
      width: logicalWidth,
      height: logicalHeight,
      lines,
      scale
    };
    this.cache.set(key, result);
    if (this.cache.size > this.maxCacheSize) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    return result;
  }

  private keyFor(text: string, style: TextStyle, maxWidth?: number): string {
    return [
      text,
      style.fontFamily ?? '',
      style.fontSize ?? 14,
      style.fontWeight ?? 400,
      style.lineHeight ?? 1.35,
      maxWidth == null ? '' : Math.round(maxWidth * 2) / 2
    ].join('|');
  }

  clear(): void {
    this.cache.clear();
  }
}

export function createCanvasTextMeasurer(options?: CanvasTextOptions): CanvasTextMeasurer {
  return new CanvasTextMeasurer(options);
}
