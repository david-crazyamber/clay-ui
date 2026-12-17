import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultTextMeasurer,
  createRawUI,
  normalizeInsets,
  parseColor,
  ResourceCache,
  resolveAppearance,
  resolveDimension
} from '../packages/core/dist/index.js';
import { createFlexLayoutProvider } from '../packages/layout-flex/dist/index.js';
import { MockBackend } from './helpers/mock-backend.mjs';

function makeUI(root, extra = {}) {
  return createRawUI({
    root,
    layout: createFlexLayoutProvider(),
    textMeasurer: createDefaultTextMeasurer(),
    width: 200,
    height: 100,
    ...extra
  });
}

const pointer = (type, x, y, extra = {}) => ({
  type,
  x,
  y,
  pointerId: 1,
  button: 0,
  timeStamp: 1000,
  pointerType: 'mouse',
  ...extra
});

test('style helpers: colors, insets, dimensions', () => {
  assert.deepEqual(parseColor('#ff0000'), [1, 0, 0, 1]);
  assert.deepEqual(parseColor('#0f08'), [0, 1, 0, 0x88 / 255]);
  assert.deepEqual(parseColor('rgba(255, 0, 0, 0.5)'), [1, 0, 0, 0.5]);
  assert.deepEqual(parseColor('transparent'), [0, 0, 0, 0]);
  assert.deepEqual(normalizeInsets(4), { top: 4, right: 4, bottom: 4, left: 4 });
  assert.deepEqual(normalizeInsets([2, 3]), { top: 2, right: 3, bottom: 2, left: 3 });
  assert.deepEqual(normalizeInsets([1, 2, 3, 4]), { top: 1, right: 2, bottom: 3, left: 4 });
  assert.equal(resolveDimension('50%', 200), 100);
  assert.equal(resolveDimension(12, 200), 12);
  assert.equal(resolveDimension('auto', 200), undefined);
});

test('resolveAppearance merges theme, node style and state', () => {
  const node = {
    id: 'btn',
    role: 'button',
    style: { backgroundColor: '#222222' },
    states: { hover: { color: '#00ff00' } }
  };
  const theme = { button: { backgroundColor: '#111111', color: '#eeeeee' } };
  const normal = resolveAppearance(node, theme, 'normal');
  assert.equal(normal.style.backgroundColor, '#222222');
  assert.equal(normal.style.color, '#eeeeee');
  const hover = resolveAppearance(node, theme, 'hover');
  assert.equal(hover.style.color, '#00ff00');
});

test('layout + render command order, opacity, nine-slice and clip', () => {
  const root = {
    id: 'root',
    style: { backgroundColor: '#000000', flexDirection: 'column' },
    children: [
      {
        id: 'header',
        style: { height: 30, flexShrink: 0, backgroundColor: '#112233' },
        children: [{ id: 'title', text: 'Hi', style: { fontSize: 10 } }]
      },
      {
        id: 'body',
        style: { flexGrow: 1, flexDirection: 'row', gap: 4, padding: 4, opacity: 0.8 },
        children: [
          { id: 'left', style: { width: 40, backgroundColor: '#ff0000', opacity: 0.5 } },
          {
            id: 'right',
            texture: 'panel-tex',
            nineSlice: 8,
            style: { flexGrow: 1, backgroundColor: '#00ff00', overflow: 'hidden' },
            children: [{ id: 'inner', style: { width: 100, height: 80, backgroundColor: '#0000ff' } }]
          }
        ]
      }
    ]
  };
  const ui = makeUI(root);
  const backend = new MockBackend();
  assert.equal(ui.render(backend, { force: true, time: 1 }), true);

  assert.deepEqual(ui.getRect('header'), { x: 0, y: 0, width: 200, height: 30 });
  assert.deepEqual(ui.getRect('body'), { x: 0, y: 30, width: 200, height: 70 });
  assert.deepEqual(ui.getRect('left'), { x: 4, y: 34, width: 40, height: 62 });
  assert.deepEqual(ui.getRect('right'), { x: 48, y: 34, width: 148, height: 62 });

  const kinds = backend.commands.map((c) => c.type);
  assert.equal(kinds[0], 'viewport');
  assert.equal(kinds[1], 'beginFrame');
  assert.equal(kinds.at(-1), 'endFrame');
  const quads = backend.ofType('quad');
  assert.equal(quads[0].color[0], 0);
  assert.equal(quads.length, 5);
  assert.equal(quads[1].color[0], 0x11 / 255);

  const leftQuad = quads.find((q) => q.x === 4 && q.y === 34 && q.width === 40);
  assert.ok(Math.abs(leftQuad.opacity - 0.4) < 1e-9, 'opacity is inherited and multiplied');

  const nine = backend.ofType('nineSlice');
  assert.equal(nine.length, 1);
  assert.equal(nine[0].texture, 'panel-tex');
  assert.equal(nine[0].border.top, 8);

  const text = backend.ofType('text');
  assert.equal(text.length, 1);
  assert.equal(text[0].text, 'Hi');
  assert.equal(text[0].x, 0);
  assert.equal(text[0].y, 0);

  const clips = backend.commands.map((c) => c.type).filter((k) => k === 'pushClip' || k === 'popClip');
  assert.deepEqual(clips, ['pushClip', 'popClip']);
  const pushIdx = kinds.indexOf('pushClip');
  const popIdx = kinds.indexOf('popClip');
  const innerIdx = backend.commands.findIndex((c) => c.type === 'quad' && c.width === 100);
  assert.ok(pushIdx < innerIdx && innerIdx < popIdx);

  // dirty tracking
  backend.reset();
  assert.equal(ui.render(backend), false);
  assert.equal(backend.commands.length, 0);
  ui.setStyle('left', { backgroundColor: '#ffffff' });
  assert.equal(ui.render(backend), true);
  ui.invalidate();
  assert.equal(ui.needsLayout, true);
});

test('zIndex affects both paint order and hit test order', () => {
  const root = {
    id: 'root',
    style: { flexDirection: 'row' },
    children: [
      {
        id: 'low',
        onClick: () => {},
        style: { position: 'absolute', left: 0, top: 0, width: 100, height: 100, backgroundColor: '#111111', zIndex: 1 }
      },
      {
        id: 'high',
        onClick: () => {},
        style: { position: 'absolute', left: 20, top: 20, width: 100, height: 100, backgroundColor: '#222222', zIndex: 5 }
      }
    ]
  };
  const ui = makeUI(root);
  const backend = new MockBackend();
  ui.render(backend, { force: true });
  const quads = backend.ofType('quad');
  assert.equal(quads[0].color[0], 0x11 / 255);
  assert.equal(quads[1].color[0], 0x22 / 255);
  assert.equal(ui.hitTest(50, 50).id, 'high');
  assert.equal(ui.hitTest(10, 10).id, 'low');
});

test('hit test respects clipping and pointerEvents', () => {
  const root = {
    id: 'root',
    style: { flexDirection: 'column' },
    children: [
      {
        id: 'clip',
        style: { position: 'relative', width: 100, height: 60, overflow: 'hidden', backgroundColor: '#000000' },
        children: [
          {
            id: 'tall',
            onClick: () => {},
            style: { position: 'absolute', left: 0, top: 0, width: 100, height: 140, backgroundColor: '#111111' }
          },
          {
            id: 'badge',
            onClick: () => {},
            style: { position: 'absolute', right: 4, top: 4, width: 20, height: 20, zIndex: 2, backgroundColor: '#222222' }
          }
        ]
      },
      { id: 'pass', pointerEvents: 'none', style: { width: 50, height: 20, backgroundColor: '#333333' } }
    ]
  };
  const ui = makeUI(root);
  ui.layout();
  assert.equal(ui.hitTest(50, 20).id, 'tall');
  assert.equal(ui.hitTest(90, 20).id, 'badge');
  const belowClip = ui.hitTest(50, 80);
  assert.notEqual(belowClip?.id, 'tall');
  const passPoint = ui.hitTest(10, 70);
  assert.notEqual(passPoint?.id, 'pass');
});

test('pointer events: capture/target/bubble order and stopPropagation', () => {
  const order = [];
  const root = {
    id: 'root',
    style: { flexDirection: 'row' },
    capture: {
      onClick: (e) => order.push(`root-capture:${e.phase}`),
      onPointerDown: (e) => order.push(`root-capture-down:${e.phase}`)
    },
    onClick: (e) => order.push(`root-bubble:${e.phase}`),
    children: [
      {
        id: 'a',
        style: { width: 100, height: 100 },
        capture: { onClick: (e) => order.push(`a-capture:${e.phase}`) },
        onClick: (e) => order.push(`a-bubble:${e.phase}`),
        children: [
          {
            id: 'b',
            style: { position: 'absolute', left: 10, top: 10, width: 30, height: 30 },
            onClick: (e) => order.push(`b-target:${e.phase}`),
            onTap: () => order.push('b-tap')
          }
        ]
      }
    ]
  };
  const ui = makeUI(root);
  assert.equal(ui.handlePointerEvent(pointer('down', 15, 15)), true);
  assert.equal(ui.handlePointerEvent(pointer('up', 15, 15)), true);
  assert.deepEqual(order, [
    'root-capture-down:capture',
    'root-capture:capture',
    'a-capture:capture',
    'b-target:target',
    'b-tap',
    'a-bubble:bubble',
    'root-bubble:bubble'
  ]);

  // stopPropagation in bubble prevents parent bubble handlers
  order.length = 0;
  const stopped = makeUI({
    id: 'root',
    style: { flexDirection: 'row' },
    onClick: () => order.push('root'),
    children: [
      {
        id: 'child',
        style: { width: 50, height: 50 },
        onClick: (e) => {
          order.push('child');
          e.stopPropagation();
        }
      }
    ]
  });
  stopped.handlePointerEvent(pointer('down', 10, 10));
  stopped.handlePointerEvent(pointer('up', 10, 10));
  assert.deepEqual(order, ['child']);
});

test('disabled nodes ignore click; hover and pressed states update', () => {
  let clicks = 0;
  const ui = makeUI({
    id: 'root',
    style: { flexDirection: 'row', gap: 10 },
    children: [
      {
        id: 'btn',
        style: { width: 80, height: 40, backgroundColor: '#222222' },
        states: { hover: { backgroundColor: '#333333' }, pressed: { backgroundColor: '#444444' } },
        onClick: () => clicks++
      },
      { id: 'off', disabled: true, style: { width: 80, height: 40 }, onClick: () => clicks++ }
    ]
  });
  ui.layout();
  assert.equal(ui.getState('btn'), 'normal');

  ui.handlePointerEvent(pointer('move', 20, 20));
  assert.equal(ui.getState('btn'), 'hover');
  assert.equal(ui.getResolvedStyle('btn').style.backgroundColor, '#333333');

  ui.handlePointerEvent(pointer('down', 20, 20));
  assert.equal(ui.getState('btn'), 'pressed');
  ui.handlePointerEvent(pointer('up', 20, 20));
  assert.equal(clicks, 1);
  assert.equal(ui.getState('btn'), 'hover');

  const offRect = ui.getRect('off');
  ui.handlePointerEvent(pointer('down', offRect.x + 10, offRect.y + 10));
  ui.handlePointerEvent(pointer('up', offRect.x + 10, offRect.y + 10));
  assert.equal(clicks, 1);
  assert.equal(ui.getState('off'), 'disabled');

  // leave
  ui.handlePointerEvent(pointer('move', 190, 90));
  assert.equal(ui.getState('btn'), 'normal');
});

test('hover enter/leave handlers and pointer move outside', () => {
  const events = [];
  const ui = makeUI({
    id: 'root',
    style: { flexDirection: 'row' },
    children: [
      {
        id: 'box',
        style: { width: 80, height: 80 },
        onPointerEnter: (e) => events.push(`enter:${e.target.id}`),
        onPointerLeave: (e) => events.push(`leave:${e.target.id}`)
      }
    ]
  });
  ui.layout();
  ui.handlePointerEvent(pointer('move', 10, 10));
  ui.handlePointerEvent(pointer('move', 20, 20));
  ui.handlePointerEvent(pointer('move', 150, 90));
  assert.deepEqual(events, ['enter:box', 'leave:box']);
});

test('pointer capture routes move/up outside the node and suppresses click', () => {
  const moves = [];
  let clicks = 0;
  let ups = 0;
  const ui = makeUI({
    id: 'root',
    style: { flexDirection: 'row' },
    onPointerMove: (e) => moves.push(`root:${Math.round(e.x)},${Math.round(e.y)}`),
    children: [
      {
        id: 'drag',
        style: { width: 50, height: 50 },
        onPointerDown: (e) => {
          ui.setPointerCapture(e.pointerId, 'drag');
        },
        onPointerMove: (e) => moves.push(`drag:${Math.round(e.x)},${Math.round(e.y)}`),
        onPointerUp: () => ups++,
        onClick: () => clicks++
      }
    ]
  });
  ui.layout();
  ui.handlePointerEvent(pointer('down', 10, 10));
  assert.equal(ui.handlePointerEvent(pointer('move', 150, 80)), true);
  assert.deepEqual(moves, ['drag:150,80', 'root:150,80']);
  ui.handlePointerEvent(pointer('up', 150, 80));
  assert.equal(ups, 1);
  assert.equal(clicks, 0);

  // Without capture, up outside does not click either.
  ui.handlePointerEvent(pointer('down', 10, 10));
  ui.releasePointerCapture(1);
  ui.handlePointerEvent(pointer('up', 150, 80));
  assert.equal(clicks, 0);
});

test('pointercancel clears pressed state', () => {
  const seen = [];
  const ui = makeUI({
    id: 'root',
    style: { flexDirection: 'row' },
    children: [
      {
        id: 'a',
        style: { width: 50, height: 50 },
        onPointerCancel: (e) => seen.push(e.type)
      }
    ]
  });
  ui.layout();
  ui.handlePointerEvent(pointer('down', 10, 10));
  assert.equal(ui.getState('a'), 'pressed');
  ui.handlePointerEvent(pointer('cancel', 10, 10));
  assert.deepEqual(seen, ['pointercancel']);
  assert.notEqual(ui.getState('a'), 'pressed');
});

test('theme switching, visibility, text updates and resize invalidate layout', () => {
  const backend = new MockBackend();
  const ui = makeUI({
    id: 'root',
    style: { flexDirection: 'column' },
    children: [
      { id: 'label', role: 'accent', text: '0', style: { fontSize: 12 } },
      { id: 'hidden', style: { height: 20 } },
      { id: 'filler', style: { flexGrow: 1 } }
    ]
  }, {
    theme: { accent: { color: '#38bdf8' } }
  });
  ui.render(backend, { force: true });
  assert.equal(ui.getResolvedStyle('label').style.color, '#38bdf8');
  ui.setTheme({ accent: { color: '#fbbf24' } });
  assert.equal(ui.getResolvedStyle('label').style.color, '#fbbf24');

  const layoutBefore = ui.layoutCount;
  ui.setText('label', '100');
  ui.render(backend, { force: true });
  assert.ok(ui.layoutCount > layoutBefore);

  ui.setVisible('hidden', false);
  ui.layout();
  assert.equal(ui.getRect('hidden').height, 0);
  const fillerWidth = ui.getRect('filler').width;

  ui.resize(300, 120);
  assert.equal(ui.needsLayout, true);
  ui.layout();
  assert.equal(ui.getRect('filler').width, 300);
  assert.ok(fillerWidth === 200);
  assert.equal(ui.width, 300);
});

test('ResourceCache tracks loading, ready and error states', async () => {
  const cache = new ResourceCache(async (key) => {
    if (key === 'bad') throw new Error('nope');
    return `value:${key}`;
  });
  assert.equal(cache.getState('a'), 'idle');
  const promise = cache.load('a');
  assert.equal(cache.getState('a'), 'loading');
  assert.equal(await promise, 'value:a');
  assert.equal(cache.getState('a'), 'ready');
  assert.equal(cache.get('a'), 'value:a');
  assert.equal(await cache.load('a'), 'value:a');
  await assert.rejects(() => cache.load('bad'), /nope/);
  assert.equal(cache.getState('bad'), 'error');
  cache.delete('a');
  assert.equal(cache.getState('a'), 'idle');
});
