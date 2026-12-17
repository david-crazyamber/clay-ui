import { createMinigameInputBackend, type MinigamePlatform } from '@ndui/input-minigame';
import { WebGLRenderBackend } from '@ndui/render-webgl';
import { CanvasTextMeasurer, CanvasTextRasterizer } from '@ndui/text-canvas';
import type {
  CallbackMessage,
  NormalizedPointerEvent,
  TextureHandle,
  Viewport
} from '@ndui/core';
import type { GlueLayer } from './h5-base.js';

export interface MinigameGlueOptions {
  platform: MinigamePlatform;
  createCanvas: () => HTMLCanvasElement;
  screenWidth: number;
  screenHeight: number;
  dpr?: number;
  clearColor?: string;
  loadImage?: (url: string) => Promise<{ width: number; height: number } & TexImageSource>;
}

export function createMinigameGlue(options: MinigameGlueOptions): GlueLayer {
  const dpr = options.dpr ?? 1;
  const canvas = options.createCanvas();
  canvas.width = Math.floor(options.screenWidth * dpr);
  canvas.height = Math.floor(options.screenHeight * dpr);
  if (canvas.style) {
    canvas.style.width = `${options.screenWidth}px`;
    canvas.style.height = `${options.screenHeight}px`;
  }

  const textRasterizer = new CanvasTextRasterizer({
    createCanvas: () => options.createCanvas(),
    scale: 2
  });
  const backend = new WebGLRenderBackend({
    canvas,
    dpr,
    clearColor: options.clearColor,
    textRasterizer,
    textMeasurer: new CanvasTextMeasurer({ createCanvas: () => options.createCanvas() })
  });

  let viewport: Viewport = { width: options.screenWidth, height: options.screenHeight, dpr };
  const pointerListeners = new Set<(event: NormalizedPointerEvent) => void>();
  const callbackListeners = new Set<(message: CallbackMessage) => void>();
  const textureCache = new Map<string, Promise<TextureHandle>>();

  const input = createMinigameInputBackend({
    platform: options.platform,
    getViewport: () => ({ width: viewport.width, height: viewport.height }),
    canvasWidth: canvas.width,
    canvasHeight: canvas.height
  });
  input.onPointer((event) => {
    for (const listener of pointerListeners) listener(event);
  });

  const loadImage =
    options.loadImage ??
    ((url: string) =>
      new Promise<{ width: number; height: number } & TexImageSource>((resolve, reject) => {
        const createImage = (options.platform as unknown as { createImage?: () => any }).createImage;
        if (!createImage) {
          reject(new Error('Minigame platform does not expose createImage; pass loadImage'));
          return;
        }
        const image = createImage();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Failed to load texture: ${url}`));
        image.src = url;
      }));

  return {
    backend,
    textMeasurer: backend.textMeasurer,
    loadTexture(url) {
      const existing = textureCache.get(url);
      if (existing) return existing;
      const promise = loadImage(url).then((image) => backend.createTexture(image));
      textureCache.set(url, promise);
      return promise;
    },
    onPointer(callback) {
      pointerListeners.add(callback);
      return () => pointerListeners.delete(callback);
    },
    setViewport(next) {
      viewport = { ...next };
      backend.setViewport(viewport);
    },
    reportCallback(message) {
      for (const listener of callbackListeners) listener(message);
    },
    onCallback(handler) {
      callbackListeners.add(handler);
      return () => callbackListeners.delete(handler);
    },
    destroy() {
      input.destroy();
      pointerListeners.clear();
      callbackListeners.clear();
      textureCache.clear();
      backend.dispose();
    }
  };
}
