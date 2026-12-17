import Renderer from '../vendor/source/src/Renderer.js';
import Shader from '../vendor/source/src/Shader.js';
import Mesh from '../vendor/source/src/Mesh.js';
import Material from '../vendor/source/src/Material.js';
import Geometry from '../vendor/source/src/Geometry.js';
import Texture2D from '../vendor/source/src/Texture2D.js';
import {
  CanvasTextMeasurer,
  CanvasTextRasterizer,
  type RasterizedText
} from '@ndui/text-canvas';
import {
  parseColor,
  type ColorInput,
  type FrameInfo,
  type Insets,
  type NineSliceCommand,
  type QuadCommand,
  type Rect,
  type RenderBackend,
  type RGBA,
  type TextCommand,
  type TextMeasurer,
  type TextureHandle,
  type TextureSource,
  type Viewport
} from '@ndui/core';

const GL_LINEAR = 0x2601;
const GL_CLAMP_TO_EDGE = 0x812f;

const VERTEX_SHADER = `
attribute vec2 aPos;
attribute vec4 aColor;
attribute vec2 aLocal;
attribute vec2 aSize;
attribute vec4 aBorder;
attribute vec4 aUVRect;
attribute vec2 aTexSize;
uniform vec2 uViewport;
varying vec4 vColor;
varying vec2 vLocal;
varying vec2 vSize;
varying vec4 vBorder;
varying vec4 vUVRect;
varying vec2 vTexSize;
void main() {
  vec2 ndc = vec2((aPos.x / uViewport.x) * 2.0 - 1.0, 1.0 - (aPos.y / uViewport.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  vColor = aColor;
  vLocal = aLocal;
  vSize = aSize;
  vBorder = aBorder;
  vUVRect = aUVRect;
  vTexSize = aTexSize;
}
`;

const FRAGMENT_SHADER = `
precision mediump float;
uniform sampler2D uTex;
varying vec4 vColor;
varying vec2 vLocal;
varying vec2 vSize;
varying vec4 vBorder;
varying vec4 vUVRect;
varying vec2 vTexSize;
void main() {
  vec2 uvPx;
  bool nine = vBorder.x > 0.0 || vBorder.y > 0.0 || vBorder.z > 0.0 || vBorder.w > 0.0;
  if (nine) {
    float W = max(vSize.x, 1.0);
    float H = max(vSize.y, 1.0);
    float texW = max(vTexSize.x, 1.0);
    float texH = max(vTexSize.y, 1.0);
    float L = vBorder.x;
    float T = vBorder.y;
    float R = vBorder.z;
    float B = vBorder.w;
    float x = vLocal.x;
    float y = vLocal.y;
    float u;
    if (x < L) {
      u = x;
    } else if (x > W - R) {
      u = texW - (W - x);
    } else {
      u = L + (x - L) * max(texW - L - R, 0.0) / max(W - L - R, 0.001);
    }
    float v;
    if (y < T) {
      v = y;
    } else if (y > H - B) {
      v = texH - (H - y);
    } else {
      v = T + (y - T) * max(texH - T - B, 0.0) / max(H - T - B, 0.001);
    }
    uvPx = vec2(clamp(u / texW, 0.0, 1.0), clamp(v / texH, 0.0, 1.0));
  } else {
    uvPx = clamp(vLocal / max(vSize, vec2(1.0)), 0.0, 1.0);
  }
  vec2 uv = vUVRect.xy + uvPx * (vUVRect.zw - vUVRect.xy);
  vec4 texel = texture2D(uTex, uv);
  gl_FragColor = vec4(texel.rgb * vColor.rgb, texel.a * vColor.a);
}
`;

export interface ClayGLTextureHandle {
  readonly __nduiClayTexture: true;
  readonly texture2D: any;
  readonly width: number;
  readonly height: number;
}

export interface ClayGLBackendOptions {
  canvas: HTMLCanvasElement;
  dpr?: number;
  antialias?: boolean;
  preserveDrawingBuffer?: boolean;
  clearColor?: ColorInput;
  autoClear?: boolean;
  textRasterizer?: CanvasTextRasterizer;
  textMeasurer?: TextMeasurer;
}

interface TextCacheEntry {
  handle: ClayGLTextureHandle;
  lastUsed: number;
}

const ATTRIBUTE_LAYOUT: Array<[name: string, size: number]> = [
  ['aPos', 2],
  ['aColor', 4],
  ['aLocal', 2],
  ['aSize', 2],
  ['aBorder', 4],
  ['aUVRect', 4],
  ['aTexSize', 2]
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function intersectRect(a: Rect, b: Rect): Rect {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  if (x2 <= x1 || y2 <= y1) return { x: x1, y: y1, width: 0, height: 0 };
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

export class ClayGLRenderBackend implements RenderBackend {
  readonly renderer: any;
  readonly gl: WebGLRenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly textMeasurer: TextMeasurer;
  readonly textRasterizer: CanvasTextRasterizer;

  private readonly geometry: any;
  private readonly material: any;
  private readonly mesh: any;
  private readonly whiteTex: ClayGLTextureHandle;
  private readonly buffers: Record<string, number[]> = {};
  private batchTexture: ClayGLTextureHandle | null = null;

  private logicalWidth = 1;
  private logicalHeight = 1;
  private dpr: number;
  private clipStack: (Rect | null)[] = [null];

  private readonly clearColor: RGBA;
  private readonly autoClear: boolean;
  private readonly textures = new Set<ClayGLTextureHandle>();
  private readonly textCache = new Map<string, TextCacheEntry>();
  private textClock = 0;

  drawCalls = 0;
  quadCount = 0;

  constructor(options: ClayGLBackendOptions) {
    this.canvas = options.canvas;
    this.renderer = new Renderer({
      canvas: options.canvas,
      alpha: true,
      depth: false,
      stencil: false,
      antialias: options.antialias ?? true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? true,
      throwError: true
    });
    this.gl = this.renderer.gl;
    this.dpr = options.dpr ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    this.clearColor = options.clearColor ? parseColor(options.clearColor) : [0, 0, 0, 1];
    this.autoClear = options.autoClear ?? true;
    this.textRasterizer =
      options.textRasterizer ?? new CanvasTextRasterizer({ scale: Math.max(2, this.dpr) });
    this.textMeasurer = options.textMeasurer ?? new CanvasTextMeasurer();

    for (const [name] of ATTRIBUTE_LAYOUT) this.buffers[name] = [];

    const geometry = new Geometry({ dynamic: true });
    for (const [name, size] of ATTRIBUTE_LAYOUT) geometry.createAttribute(name, 'float', size);
    geometry.mainAttribute = 'aPos';
    this.geometry = geometry;

    const shader = new Shader(VERTEX_SHADER, FRAGMENT_SHADER);
    this.material = new Material({
      shader,
      depthTest: false,
      depthMask: false,
      transparent: true
    });
    this.mesh = new Mesh({
      geometry,
      material: this.material,
      culling: false,
      frustumCulling: false
    });
    this.whiteTex = this.createTextureFromCanvas(this.makeWhiteCanvas()) as ClayGLTextureHandle;
  }

  private makeWhiteCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context is unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1, 1);
    return canvas;
  }

  private createTextureFromCanvas(source: TexImageSource & { width: number; height: number }): ClayGLTextureHandle {
    const tex = new Texture2D({ image: source });
    tex.flipY = false;
    tex.useMipmap = false;
    tex.minFilter = GL_LINEAR;
    tex.magFilter = GL_LINEAR;
    tex.wrapS = GL_CLAMP_TO_EDGE;
    tex.wrapT = GL_CLAMP_TO_EDGE;
    tex.premultiplyAlpha = false;
    const handle: ClayGLTextureHandle = {
      __nduiClayTexture: true,
      texture2D: tex,
      width: source.width,
      height: source.height
    };
    this.textures.add(handle);
    return handle;
  }

  createTexture(source: TextureSource): TextureHandle {
    const src = source as HTMLCanvasElement | HTMLImageElement | ImageBitmap;
    if (!src || !(src as any).width || !(src as any).height) {
      throw new Error('Texture source requires width and height');
    }
    return this.createTextureFromCanvas(src as TexImageSource & { width: number; height: number });
  }

  destroyTexture(handle: TextureHandle): void {
    const h = handle as ClayGLTextureHandle;
    if (!h || !h.__nduiClayTexture) return;
    this.textures.delete(h);
    if (this.batchTexture === h) this.batchTexture = null;
    for (const [key, entry] of this.textCache) {
      if (entry.handle === h) this.textCache.delete(key);
    }
    if (typeof h.texture2D.dispose === 'function') h.texture2D.dispose(this.renderer);
  }

  setViewport(viewport: Viewport): void {
    this.logicalWidth = Math.max(1, viewport.width);
    this.logicalHeight = Math.max(1, viewport.height);
    if (viewport.dpr != null && viewport.dpr > 0) this.dpr = viewport.dpr;
    const w = Math.max(1, Math.round(this.logicalWidth * this.dpr));
    const h = Math.max(1, Math.round(this.logicalHeight * this.dpr));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.renderer.devicePixelRatio = this.dpr;
    this.renderer.setViewport({
      x: 0,
      y: 0,
      width: this.logicalWidth,
      height: this.logicalHeight,
      devicePixelRatio: this.dpr
    });
  }

  beginFrame(frame: FrameInfo): void {
    if (frame.viewport.width !== this.logicalWidth || frame.viewport.height !== this.logicalHeight) {
      this.setViewport(frame.viewport);
    }
    this.clearBuffers();
    this.batchTexture = null;
    this.drawCalls = 0;
    this.quadCount = 0;
    this.clipStack = [null];
    const gl = this.gl;
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (this.autoClear) {
      gl.clearColor(this.clearColor[0], this.clearColor[1], this.clearColor[2], this.clearColor[3]);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }

  endFrame(): void {
    this.flush();
  }

  private clearBuffers(): void {
    for (const [name] of ATTRIBUTE_LAYOUT) this.buffers[name].length = 0;
  }

  private pushQuad(opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    texture: ClayGLTextureHandle;
    color: RGBA;
    opacity: number;
    uv: [number, number, number, number];
    border?: Insets;
  }): void {
    if (opts.width <= 0 || opts.height <= 0) return;
    if (this.batchTexture !== opts.texture) {
      this.flush();
      this.batchTexture = opts.texture;
    }
    const r = opts.color[0];
    const g = opts.color[1];
    const b = opts.color[2];
    const a = clamp01(opts.color[3] * opts.opacity);
    const border = opts.border;
    const bl = border?.left ?? 0;
    const bt = border?.top ?? 0;
    const br = border?.right ?? 0;
    const bb = border?.bottom ?? 0;
    const [u0, v0, u1, v1] = opts.uv;
    const texW = opts.texture.width;
    const texH = opts.texture.height;
    const { x, y, width: w, height: h } = opts;
    const { aPos, aColor, aLocal, aSize, aBorder, aUVRect, aTexSize } = this.buffers;

    const putVertex = (px: number, py: number, lx: number, ly: number) => {
      aPos.push(px, py);
      aColor.push(r, g, b, a);
      aLocal.push(lx, ly);
      aSize.push(w, h);
      aBorder.push(bl, bt, br, bb);
      aUVRect.push(u0, v0, u1, v1);
      aTexSize.push(texW, texH);
    };
    putVertex(x, y, 0, 0);
    putVertex(x + w, y, w, 0);
    putVertex(x + w, y + h, w, h);
    putVertex(x, y, 0, 0);
    putVertex(x + w, y + h, w, h);
    putVertex(x, y + h, 0, h);
    this.quadCount++;
  }

  drawQuad(cmd: QuadCommand): void {
    const tex = cmd.texture == null ? this.whiteTex : (cmd.texture as ClayGLTextureHandle);
    if (!tex || !tex.__nduiClayTexture) throw new Error('Unknown texture handle');
    this.pushQuad({
      x: cmd.x,
      y: cmd.y,
      width: cmd.width,
      height: cmd.height,
      texture: tex,
      color: cmd.color,
      opacity: cmd.opacity,
      uv: cmd.uv ?? [0, 0, 1, 1]
    });
  }

  drawNineSlice(cmd: NineSliceCommand): void {
    const tex = cmd.texture as ClayGLTextureHandle;
    if (!tex || !tex.__nduiClayTexture) throw new Error('Unknown texture handle');
    this.pushQuad({
      x: cmd.x,
      y: cmd.y,
      width: cmd.width,
      height: cmd.height,
      texture: tex,
      color: cmd.color,
      opacity: cmd.opacity,
      uv: cmd.uv ?? [0, 0, 1, 1],
      border: cmd.border
    });
  }

  drawText(cmd: TextCommand): void {
    if (!cmd.text) return;
    const maxWidth = cmd.width > 0 ? cmd.width : undefined;
    const raster = this.textRasterizer.rasterize(cmd.text, cmd.style, maxWidth);
    const tex = this.getTextTexture(raster);
    const w = raster.width;
    const h = raster.height;
    let x = cmd.x;
    if (cmd.align === 'center') x = cmd.x + (cmd.width - w) / 2;
    else if (cmd.align === 'right') x = cmd.x + cmd.width - w;
    let y = cmd.y;
    if (cmd.verticalAlign === 'middle') y = cmd.y + (cmd.height - h) / 2;
    else if (cmd.verticalAlign === 'bottom') y = cmd.y + cmd.height - h;
    this.pushQuad({
      x,
      y,
      width: w,
      height: h,
      texture: tex,
      color: cmd.color,
      opacity: cmd.opacity,
      uv: [0, 0, 1, 1]
    });
  }

  private getTextTexture(raster: RasterizedText): ClayGLTextureHandle {
    this.textClock++;
    const cached = this.textCache.get(raster.key);
    if (cached) {
      cached.lastUsed = this.textClock;
      return cached.handle;
    }
    const handle = this.createTextureFromCanvas(raster.canvas);
    this.textCache.set(raster.key, { handle, lastUsed: this.textClock });
    if (this.textCache.size > 512) {
      let oldestKey: string | null = null;
      let oldest = Infinity;
      for (const [key, entry] of this.textCache) {
        if (entry.lastUsed < oldest) {
          oldest = entry.lastUsed;
          oldestKey = key;
        }
      }
      if (oldestKey) {
        const entry = this.textCache.get(oldestKey);
        this.textCache.delete(oldestKey);
        if (entry) this.destroyTexture(entry.handle);
      }
    }
    return handle;
  }

  pushClip(rect: Rect): void {
    this.flush();
    const prev = this.clipStack[this.clipStack.length - 1] ?? null;
    const viewport: Rect = {
      x: 0,
      y: 0,
      width: this.logicalWidth,
      height: this.logicalHeight
    };
    const clipped = intersectRect(prev ?? viewport, rect);
    this.clipStack.push(clipped);
    this.applyScissor(clipped);
  }

  popClip(): void {
    this.flush();
    if (this.clipStack.length > 1) this.clipStack.pop();
    this.applyScissor(this.clipStack[this.clipStack.length - 1] ?? null);
  }

  private applyScissor(clip: Rect | null): void {
    const gl = this.gl;
    if (!clip) {
      gl.disable(gl.SCISSOR_TEST);
      return;
    }
    gl.enable(gl.SCISSOR_TEST);
    if (clip.width <= 0 || clip.height <= 0) {
      gl.scissor(0, 0, 0, 0);
      return;
    }
    const x = Math.round(clip.x * this.dpr);
    const y = Math.round((this.logicalHeight - (clip.y + clip.height)) * this.dpr);
    const w = Math.max(0, Math.round(clip.width * this.dpr));
    const h = Math.max(0, Math.round(clip.height * this.dpr));
    gl.scissor(x, y, w, h);
  }

  flush(): void {
    if (!this.batchTexture) return;
    const aPos = this.buffers.aPos;
    const vertexCount = aPos.length / 2;
    if (vertexCount === 0) return;
    for (const [name] of ATTRIBUTE_LAYOUT) {
      const attr = this.geometry.getAttribute(name);
      attr.value = new Float32Array(this.buffers[name]);
      this.geometry.dirtyAttribute(name);
    }
    this.geometry.dirty();
    this.material.set('uViewport', [this.logicalWidth, this.logicalHeight]);
    this.material.set('uTex', this.batchTexture.texture2D);
    this.renderer.renderPass([this.mesh], null);
    this.drawCalls++;
    this.clearBuffers();
  }

  dispose(): void {
    for (const handle of this.textures) {
      if (typeof handle.texture2D.dispose === 'function') handle.texture2D.dispose(this.renderer);
    }
    this.textures.clear();
    this.textCache.clear();
  }
}

export function createClayGLRenderBackend(options: ClayGLBackendOptions): ClayGLRenderBackend {
  return new ClayGLRenderBackend(options);
}
