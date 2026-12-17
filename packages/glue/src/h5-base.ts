import { createDOMInputBackend } from '@ndui/input-dom';
import type {
  CallbackMessage,
  NormalizedPointerEvent,
  PlatformGlue,
  RenderBackend,
  TextMeasurer,
  TextureHandle,
  Viewport
} from '@ndui/core';

export type GlueRenderBackend = RenderBackend & {
  readonly textMeasurer: TextMeasurer;
  dispose(): void;
};

export interface GlueLayer extends PlatformGlue {
  readonly backend: GlueRenderBackend;
  readonly textMeasurer: TextMeasurer;
  onCallback(handler: (message: CallbackMessage) => void): () => void;
  destroy(): void;
}

export interface H5GlueBaseOptions {
  canvas: HTMLCanvasElement;
  dpr?: number;
  clearColor?: string;
  antialias?: boolean;
  autoClear?: boolean;
}

export function createH5GlueFromBackend(
  backend: GlueRenderBackend,
  canvas: HTMLCanvasElement,
  dpr?: number
): GlueLayer {
  let viewport: Viewport = {
    width: canvas.clientWidth || canvas.width || 1,
    height: canvas.clientHeight || canvas.height || 1,
    dpr
  };

  const pointerListeners = new Set<(event: NormalizedPointerEvent) => void>();
  const callbackListeners = new Set<(message: CallbackMessage) => void>();
  const textureCache = new Map<string, Promise<TextureHandle>>();

  const input = createDOMInputBackend({
    canvas,
    getViewport: () => ({ width: viewport.width, height: viewport.height })
  });
  const unsubscribeInput = input.onPointer((event) => {
    for (const listener of pointerListeners) listener(event);
  });

  return {
    backend,
    textMeasurer: backend.textMeasurer,
    loadTexture(url: string): Promise<TextureHandle> {
      const existing = textureCache.get(url);
      if (existing) return existing;
      const promise = new Promise<TextureHandle>((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
          try {
            resolve(backend.createTexture(image));
          } catch (error) {
            reject(error);
          }
        };
        image.onerror = () => reject(new Error(`Failed to load texture: ${url}`));
        image.src = url;
      });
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
      unsubscribeInput();
      input.destroy();
      pointerListeners.clear();
      callbackListeners.clear();
      textureCache.clear();
      backend.dispose();
    }
  };
}
