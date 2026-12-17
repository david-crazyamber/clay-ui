import type { InputBackend, NormalizedPointerEvent, Size } from '@ndui/core';

export interface MinigameTouch {
  identifier?: number;
  clientX?: number;
  clientY?: number;
  x?: number;
  y?: number;
}

export interface MinigameTouchEvent {
  touches?: MinigameTouch[];
  changedTouches?: MinigameTouch[];
  timeStamp?: number;
}

export interface MinigamePlatform {
  onTouchStart(cb: (event: MinigameTouchEvent) => void): void;
  onTouchMove(cb: (event: MinigameTouchEvent) => void): void;
  onTouchEnd(cb: (event: MinigameTouchEvent) => void): void;
  onTouchCancel?(cb: (event: MinigameTouchEvent) => void): void;
  offTouchStart?(cb: (event: MinigameTouchEvent) => void): void;
  offTouchMove?(cb: (event: MinigameTouchEvent) => void): void;
  offTouchEnd?(cb: (event: MinigameTouchEvent) => void): void;
  offTouchCancel?(cb: (event: MinigameTouchEvent) => void): void;
}

export interface MinigameInputOptions {
  platform: MinigamePlatform;
  getViewport?: () => Size;
  canvasWidth?: number;
  canvasHeight?: number;
  coordinateScale?: number;
  mapPoint?: (x: number, y: number) => { x: number; y: number };
}

export interface MinigameInputBackend extends InputBackend {
  destroy(): void;
}

function readTouchPoint(touch: MinigameTouch): { x: number; y: number } {
  const x = touch.clientX ?? touch.x ?? 0;
  const y = touch.clientY ?? touch.y ?? 0;
  return { x, y };
}

export function createMinigameInputBackend(options: MinigameInputOptions): MinigameInputBackend {
  const { platform } = options;
  const callbacks = new Set<(event: NormalizedPointerEvent) => void>();
  const mapper = options.mapPoint ?? createDefaultMapper(options);

  const emit = (type: NormalizedPointerEvent['type'], event: MinigameTouchEvent) => {
    const touches = event.changedTouches ?? event.touches ?? [];
    const stamp = event.timeStamp ?? Date.now();
    for (const touch of touches) {
      const raw = readTouchPoint(touch);
      const pt = mapper(raw.x, raw.y);
      const normalized: NormalizedPointerEvent = {
        type,
        x: pt.x,
        y: pt.y,
        pointerId: touch.identifier ?? 0,
        timeStamp: stamp,
        pointerType: 'touch'
      };
      for (const cb of callbacks) cb(normalized);
    }
  };

  const onStart = (e: MinigameTouchEvent) => emit('down', e);
  const onMove = (e: MinigameTouchEvent) => emit('move', e);
  const onEnd = (e: MinigameTouchEvent) => emit('up', e);
  const onCancel = (e: MinigameTouchEvent) => emit('cancel', e);

  platform.onTouchStart(onStart);
  platform.onTouchMove(onMove);
  platform.onTouchEnd(onEnd);
  platform.onTouchCancel?.(onCancel);

  return {
    onPointer(callback) {
      callbacks.add(callback);
      return () => callbacks.delete(callback);
    },
    destroy() {
      callbacks.clear();
      platform.offTouchStart?.(onStart);
      platform.offTouchMove?.(onMove);
      platform.offTouchEnd?.(onEnd);
      platform.offTouchCancel?.(onCancel);
    }
  };
}

function createDefaultMapper(
  options: MinigameInputOptions
): (x: number, y: number) => { x: number; y: number } {
  if (options.coordinateScale != null) {
    const s = options.coordinateScale;
    return (x, y) => ({ x: x * s, y: y * s });
  }
  if (options.getViewport && options.canvasWidth && options.canvasHeight) {
    return (x, y) => {
      const viewport = options.getViewport!();
      return {
        x: x * (viewport.width / options.canvasWidth!),
        y: y * (viewport.height / options.canvasHeight!)
      };
    };
  }
  return (x, y) => ({ x, y });
}
