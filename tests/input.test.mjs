import test from 'node:test';
import assert from 'node:assert/strict';
import { createMinigameInputBackend } from '../packages/input-minigame/dist/index.js';

function makePlatform() {
  const handlers = {
    onTouchStart: null,
    onTouchMove: null,
    onTouchEnd: null,
    onTouchCancel: null
  };
  return {
    handlers,
    platform: {
      onTouchStart(cb) {
        handlers.onTouchStart = cb;
      },
      onTouchMove(cb) {
        handlers.onTouchMove = cb;
      },
      onTouchEnd(cb) {
        handlers.onTouchEnd = cb;
      },
      onTouchCancel(cb) {
        handlers.onTouchCancel = cb;
      },
      offTouchStart(cb) {
        if (handlers.onTouchStart === cb) handlers.onTouchStart = null;
      },
      offTouchMove(cb) {
        if (handlers.onTouchMove === cb) handlers.onTouchMove = null;
      },
      offTouchEnd(cb) {
        if (handlers.onTouchEnd === cb) handlers.onTouchEnd = null;
      },
      offTouchCancel(cb) {
        if (handlers.onTouchCancel === cb) handlers.onTouchCancel = null;
      }
    }
  };
}

test('minigame input normalizes touch events and supports scaling', () => {
  const { platform, handlers } = makePlatform();
  const backend = createMinigameInputBackend({
    platform,
    getViewport: () => ({ width: 320, height: 240 }),
    canvasWidth: 640,
    canvasHeight: 480
  });
  const received = [];
  const off = backend.onPointer((e) => received.push(e));

  handlers.onTouchStart({
    changedTouches: [{ identifier: 7, clientX: 200, clientY: 100 }],
    timeStamp: 123
  });
  handlers.onTouchMove({
    changedTouches: [{ identifier: 7, clientX: 260, clientY: 140 }],
    timeStamp: 124
  });
  handlers.onTouchEnd({
    changedTouches: [{ identifier: 7, clientX: 260, clientY: 140 }],
    timeStamp: 125
  });

  assert.deepEqual(received.map((e) => e.type), ['down', 'move', 'up']);
  assert.deepEqual(received[0], {
    type: 'down',
    x: 100,
    y: 50,
    pointerId: 7,
    timeStamp: 123,
    pointerType: 'touch'
  });
  assert.equal(received[1].x, 130);
  assert.equal(received[1].y, 70);

  off();
  handlers.onTouchStart({ changedTouches: [{ identifier: 1, clientX: 1, clientY: 1 }] });
  assert.equal(received.length, 3);

  backend.destroy();
  assert.equal(handlers.onTouchStart, null);
  assert.equal(handlers.onTouchMove, null);
  assert.equal(handlers.onTouchEnd, null);
});

test('minigame input supports coordinateScale and custom mapPoint, plus cancel', () => {
  const { platform, handlers } = makePlatform();
  const backend = createMinigameInputBackend({ platform, coordinateScale: 0.5 });
  const received = [];
  backend.onPointer((e) => received.push(e));
  handlers.onTouchStart({ touches: [{ x: 100, y: 60, identifier: 2 }], timeStamp: 5 });
  assert.equal(received[0].x, 50);
  assert.equal(received[0].y, 30);
  assert.equal(received[0].pointerId, 2);
  handlers.onTouchCancel({ changedTouches: [{ x: 10, y: 10 }], timeStamp: 6 });
  assert.equal(received[1].type, 'cancel');
  backend.destroy();

  const second = makePlatform();
  const mapped = createMinigameInputBackend({
    platform: second.platform,
    mapPoint: (x, y) => ({ x: x + 1, y: y + 2 })
  });
  const out = [];
  mapped.onPointer((e) => out.push(e));
  second.handlers.onTouchStart({ changedTouches: [{ clientX: 3, clientY: 4, identifier: 1 }], timeStamp: 1 });
  assert.equal(out[0].x, 4);
  assert.equal(out[0].y, 6);
  mapped.destroy();
});
