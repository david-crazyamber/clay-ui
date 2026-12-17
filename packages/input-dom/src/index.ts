import type { InputBackend, NormalizedPointerEvent, Size } from '@ndui/core';

export interface DOMInputOptions {
  canvas: HTMLCanvasElement;
  getViewport: () => Size;
  target?: HTMLElement | Window;
  preventDefault?: boolean;
  touchActionNone?: boolean;
}

export interface DOMInputBackend extends InputBackend {
  destroy(): void;
}

function isPointerEventSupported(): boolean {
  return typeof window !== 'undefined' && 'PointerEvent' in window;
}

export function createDOMInputBackend(options: DOMInputOptions): DOMInputBackend {
  const canvas = options.canvas;
  const target: EventTarget = options.target ?? canvas;
  const moveTarget: EventTarget = typeof window !== 'undefined' ? window : target;
  const callbacks = new Set<(event: NormalizedPointerEvent) => void>();
  const preventDefault = options.preventDefault !== false;
  const cleanup: Array<() => void> = [];

  if (options.touchActionNone !== false && canvas.style) {
    canvas.style.touchAction = 'none';
  }

  const mapPoint = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    const viewport = options.getViewport();
    const sx = rect.width > 0 ? viewport.width / rect.width : 1;
    const sy = rect.height > 0 ? viewport.height / rect.height : 1;
    return { x: (clientX - rect.left) * sx, y: (clientY - rect.top) * sy };
  };

  const emit = (event: NormalizedPointerEvent) => {
    for (const cb of callbacks) cb(event);
  };

  const addListener = (
    el: EventTarget,
    type: string,
    handler: (event: Event) => void,
    opts?: AddEventListenerOptions
  ) => {
    el.addEventListener(type, handler, opts);
    cleanup.push(() => el.removeEventListener(type, handler, opts));
  };

  const prevent = (e: Event) => {
    if (preventDefault && e.cancelable) e.preventDefault();
  };

  if (isPointerEventSupported()) {
    const onPointer = (type: NormalizedPointerEvent['type']) => (e: Event) => {
      const pe = e as PointerEvent;
      if (type === 'down') prevent(e);
      const pt = mapPoint(pe.clientX, pe.clientY);
      emit({
        type,
        x: pt.x,
        y: pt.y,
        pointerId: pe.pointerId,
        button: pe.button,
        timeStamp: pe.timeStamp,
        pointerType: (pe.pointerType as NormalizedPointerEvent['pointerType']) || 'unknown'
      });
    };
    addListener(target, 'pointerdown', (e) => {
      const pe = e as PointerEvent;
      try {
        canvas.setPointerCapture(pe.pointerId);
      } catch {
        // capture can fail on synthetic events
      }
      onPointer('down')(e);
    });
    addListener(moveTarget, 'pointermove', onPointer('move'));
    addListener(moveTarget, 'pointerup', onPointer('up'));
    addListener(moveTarget, 'pointercancel', onPointer('cancel'));
  } else {
    let mouseDown = false;
    addListener(target, 'mousedown', (e) => {
      const me = e as MouseEvent;
      mouseDown = true;
      prevent(e);
      const pt = mapPoint(me.clientX, me.clientY);
      emit({ type: 'down', x: pt.x, y: pt.y, pointerId: 1, button: me.button, timeStamp: me.timeStamp, pointerType: 'mouse' });
    });
    addListener(moveTarget, 'mousemove', (e) => {
      const me = e as MouseEvent;
      const pt = mapPoint(me.clientX, me.clientY);
      emit({
        type: mouseDown ? 'move' : 'move',
        x: pt.x,
        y: pt.y,
        pointerId: 1,
        button: me.button,
        timeStamp: me.timeStamp,
        pointerType: 'mouse'
      });
    });
    addListener(moveTarget, 'mouseup', (e) => {
      const me = e as MouseEvent;
      mouseDown = false;
      const pt = mapPoint(me.clientX, me.clientY);
      emit({ type: 'up', x: pt.x, y: pt.y, pointerId: 1, button: me.button, timeStamp: me.timeStamp, pointerType: 'mouse' });
    });

    const onTouch = (type: NormalizedPointerEvent['type']) => (e: Event) => {
      const te = e as TouchEvent;
      if (type === 'down') prevent(e);
      for (const touch of Array.from(te.changedTouches)) {
        const pt = mapPoint(touch.clientX, touch.clientY);
        emit({
          type,
          x: pt.x,
          y: pt.y,
          pointerId: touch.identifier,
          timeStamp: te.timeStamp,
          pointerType: 'touch'
        });
      }
    };
    addListener(target, 'touchstart', onTouch('down'), { passive: false });
    addListener(moveTarget, 'touchmove', onTouch('move'), { passive: false });
    addListener(moveTarget, 'touchend', onTouch('up'));
    addListener(moveTarget, 'touchcancel', onTouch('cancel'));
  }

  return {
    onPointer(callback) {
      callbacks.add(callback);
      return () => callbacks.delete(callback);
    },
    destroy() {
      callbacks.clear();
      for (const fn of cleanup) fn();
      cleanup.length = 0;
    }
  };
}
