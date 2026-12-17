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

const FLOATS_PER_VERTEX = 20;
const VERTICES_PER_QUAD = 6;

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

export interface WebGLTextureHandle {
  readonly __nduiWebGLTexture: true;
  readonly glTexture: WebGLTexture;
  readonly width: number;
  readonly height: number;
}

export interface WebGLBackendOptions {
  canvas: HTMLCanvasElement;
  context?: WebGLRenderingContext;
  dpr?: number;
  alpha?: boolean;
  antialias?: boolean;
  preserveDrawingBuffer?: boolean;
  clearColor?: ColorInput;
  autoClear?: boolean;
  textRasterizer?: CanvasTextRasterizer;
  textMeasurer?: TextMeasurer;
}

interface TexState {
  glTexture: WebGLTexture;
  width: number;
  height: number;
}

interface TextCacheEntry {
  handle: WebGLTextureHandle;
  lastUsed: number;
}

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

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to create WebGL shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`WebGL shader compile failed: ${log}`);
  }
  return shader;
}

function linkProgram(gl: WebGLRenderingContext): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!program) throw new Error('Unable to create WebGL program');
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`WebGL program link failed: ${log}`);
  }
  return program;
}

export class WebGLRenderBackend implements RenderBackend {
  readonly gl: WebGLRenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly textMeasurer: TextMeasurer;
  readonly textRasterizer: CanvasTextRasterizer;

  private readonly program: WebGLProgram;
  private readonly attribs: Record<string, number> = {};
  private readonly uniformViewport: WebGLUniformLocation | null;
  private readonly uniformTexture: WebGLUniformLocation | null;
  private readonly buffer: WebGLBuffer;
  private readonly whiteTex: TexState;

  private vertices: Float32Array;
  private vertexFloats = 0;
  private batchTexture: WebGLTexture | null = null;

  private logicalWidth = 1;
  private logicalHeight = 1;
  private dpr: number;
  private clipStack: (Rect | null)[] = [null];

  private readonly clearColor: RGBA;
  private readonly autoClear: boolean;
  private readonly textures = new Set<WebGLTextureHandle>();
  private readonly textCache = new Map<string, TextCacheEntry>();
  private textClock = 0;

  drawCalls = 0;
  quadCount = 0;

  constructor(options: WebGLBackendOptions) {
    this.canvas = options.canvas;
    const attrs: WebGLContextAttributes = {
      alpha: options.alpha ?? true,
      antialias: options.antialias ?? true,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? true
    };
    const gl =
      options.context ??
      (this.canvas.getContext('webgl', attrs) as WebGLRenderingContext | null) ??
      (this.canvas.getContext('experimental-webgl', attrs) as WebGLRenderingContext | null);
    if (!gl) throw new Error('Unable to create a WebGL context');
    this.gl = gl;
    this.dpr = options.dpr ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    this.clearColor = options.clearColor ? parseColor(options.clearColor) : [0, 0, 0, 1];
    this.autoClear = options.autoClear ?? true;
    this.textRasterizer =
      options.textRasterizer ?? new CanvasTextRasterizer({ scale: Math.max(2, this.dpr) });
    this.textMeasurer = options.textMeasurer ?? new CanvasTextMeasurer();

    this.program = linkProgram(gl);
    for (const name of [
      'aPos',
      'aColor',
      'aLocal',
      'aSize',
      'aBorder',
      'aUVRect',
      'aTexSize'
    ]) {
      this.attribs[name] = gl.getAttribLocation(this.program, name);
    }
    this.uniformViewport = gl.getUniformLocation(this.program, 'uViewport');
    this.uniformTexture = gl.getUniformLocation(this.program, 'uTex');
    const buffer = gl.createBuffer();
    if (!buffer) throw new Error('Unable to create WebGL buffer');
    this.buffer = buffer;

    this.whiteTex = this.createGLTextureFromPixels(1, 1, new Uint8Array([255, 255, 255, 255]));
    this.vertices = new Float32Array(FLOATS_PER_VERTEX * VERTICES_PER_QUAD * 128);
  }

  private createGLTextureFromPixels(width: number, height: number, data: Uint8Array): TexState {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Unable to create WebGL texture');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return { glTexture: tex, width, height };
  }

  createTexture(source: TextureSource): TextureHandle {
    const gl = this.gl;
    const src = source as {
      width?: number;
      height?: number;
      data?: Uint8Array;
    };
    const width = Number(src?.width ?? 0);
    const height = Number(src?.height ?? 0);
    if (!width || !height) throw new Error('Texture source requires width and height');
    const tex = gl.createTexture();
    if (!tex) throw new Error('Unable to create WebGL texture');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (src.data) {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        width,
        height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        src.data
      );
    } else {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        source as TexImageSource
      );
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    const handle: WebGLTextureHandle = {
      __nduiWebGLTexture: true,
      glTexture: tex,
      width,
      height
    };
    this.textures.add(handle);
    return handle;
  }

  destroyTexture(handle: TextureHandle): void {
    const h = handle as WebGLTextureHandle;
    if (!h || !h.__nduiWebGLTexture) return;
    this.textures.delete(h);
    this.gl.deleteTexture(h.glTexture);
    for (const [key, entry] of this.textCache) {
      if (entry.handle === h) this.textCache.delete(key);
    }
    if (this.batchTexture === h.glTexture) this.batchTexture = null;
  }

  private resolveTexState(handle: TextureHandle | null | undefined): TexState {
    if (handle == null) return this.whiteTex;
    const h = handle as WebGLTextureHandle;
    if (!h.__nduiWebGLTexture) throw new Error('Unknown texture handle');
    return { glTexture: h.glTexture, width: h.width, height: h.height };
  }

  setViewport(viewport: Viewport): void {
    this.logicalWidth = Math.max(1, viewport.width);
    this.logicalHeight = Math.max(1, viewport.height);
    if (viewport.dpr != null && viewport.dpr > 0) this.dpr = viewport.dpr;
    const w = Math.max(1, Math.round(this.logicalWidth * this.dpr));
    const h = Math.max(1, Math.round(this.logicalHeight * this.dpr));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.gl.viewport(0, 0, w, h);
  }

  beginFrame(frame: FrameInfo): void {
    if (frame.viewport.width !== this.logicalWidth || frame.viewport.height !== this.logicalHeight) {
      this.setViewport(frame.viewport);
    }
    this.vertexFloats = 0;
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

  private ensureCapacity(floats: number): void {
    if (this.vertexFloats + floats <= this.vertices.length) return;
    let next = this.vertices.length * 2;
    while (next < this.vertexFloats + floats) next *= 2;
    const grown = new Float32Array(next);
    grown.set(this.vertices.subarray(0, this.vertexFloats));
    this.vertices = grown;
  }

  private pushQuad(opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    texture: TexState;
    color: RGBA;
    opacity: number;
    uv: [number, number, number, number];
    border?: Insets;
  }): void {
    if (opts.width <= 0 || opts.height <= 0) return;
    if (this.batchTexture !== opts.texture.glTexture) {
      this.flushBatch();
      this.batchTexture = opts.texture.glTexture;
    }
    this.ensureCapacity(FLOATS_PER_VERTEX * VERTICES_PER_QUAD);
    const v = this.vertices;
    let i = this.vertexFloats;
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

    const putVertex = (px: number, py: number, lx: number, ly: number) => {
      v[i++] = px;
      v[i++] = py;
      v[i++] = r;
      v[i++] = g;
      v[i++] = b;
      v[i++] = a;
      v[i++] = lx;
      v[i++] = ly;
      v[i++] = w;
      v[i++] = h;
      v[i++] = bl;
      v[i++] = bt;
      v[i++] = br;
      v[i++] = bb;
      v[i++] = u0;
      v[i++] = v0;
      v[i++] = u1;
      v[i++] = v1;
      v[i++] = texW;
      v[i++] = texH;
    };

    putVertex(x, y, 0, 0);
    putVertex(x + w, y, w, 0);
    putVertex(x + w, y + h, w, h);
    putVertex(x, y, 0, 0);
    putVertex(x + w, y + h, w, h);
    putVertex(x, y + h, 0, h);
    this.vertexFloats = i;
    this.quadCount++;
  }

  drawQuad(cmd: QuadCommand): void {
    const tex = this.resolveTexState(cmd.texture);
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
    const tex = this.resolveTexState(cmd.texture);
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

  private getTextTexture(raster: RasterizedText): TexState {
    this.textClock++;
    const cached = this.textCache.get(raster.key);
    if (cached) {
      cached.lastUsed = this.textClock;
      return {
        glTexture: cached.handle.glTexture,
        width: cached.handle.width,
        height: cached.handle.height
      };
    }
    const handle = this.createTexture(raster.canvas) as WebGLTextureHandle;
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
    return { glTexture: handle.glTexture, width: handle.width, height: handle.height };
  }

  pushClip(rect: Rect): void {
    this.flushBatch();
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
    this.flushBatch();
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
    this.flushBatch();
  }

  private flushBatch(): void {
    if (this.vertexFloats === 0 || !this.batchTexture) {
      this.vertexFloats = 0;
      return;
    }
    const gl = this.gl;
    gl.useProgram(this.program);
    if (this.uniformViewport) {
      gl.uniform2f(this.uniformViewport, this.logicalWidth, this.logicalHeight);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.batchTexture);
    if (this.uniformTexture) gl.uniform1i(this.uniformTexture, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      this.vertices.subarray(0, this.vertexFloats),
      gl.DYNAMIC_DRAW
    );
    const stride = FLOATS_PER_VERTEX * 4;
    const layout: Array<[string, number, number]> = [
      ['aPos', 2, 0],
      ['aColor', 4, 2],
      ['aLocal', 2, 6],
      ['aSize', 2, 8],
      ['aBorder', 4, 10],
      ['aUVRect', 4, 14],
      ['aTexSize', 2, 18]
    ];
    for (const [name, size, offset] of layout) {
      const loc = this.attribs[name];
      if (loc < 0) continue;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset * 4);
    }
    const count = this.vertexFloats / FLOATS_PER_VERTEX;
    gl.drawArrays(gl.TRIANGLES, 0, count);
    this.drawCalls++;
    this.vertexFloats = 0;
  }

  dispose(): void {
    const gl = this.gl;
    for (const handle of this.textures) gl.deleteTexture(handle.glTexture);
    this.textures.clear();
    this.textCache.clear();
    gl.deleteTexture(this.whiteTex.glTexture);
    gl.deleteBuffer(this.buffer);
    gl.deleteProgram(this.program);
  }

  get clearColorValue(): RGBA {
    return [...this.clearColor] as RGBA;
  }

  get viewportSize(): { width: number; height: number } {
    return { width: this.logicalWidth, height: this.logicalHeight };
  }
}

export function createWebGLRenderBackend(options: WebGLBackendOptions): WebGLRenderBackend {
  return new WebGLRenderBackend(options);
}
