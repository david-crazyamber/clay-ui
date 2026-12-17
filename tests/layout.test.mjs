import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as taffy from '@taffyjs/wasm';
import { createDefaultTextMeasurer } from '../packages/core/dist/index.js';
import { createFlexLayoutProvider } from '../packages/layout-flex/dist/index.js';
import { createTaffyLayoutProvider } from '../packages/layout-taffy/dist/index.js';

const measure = createDefaultTextMeasurer();
const flex = createFlexLayoutProvider();
const taffyProvider = createTaffyLayoutProvider(taffy);

function layout(tree, viewport = { width: 300, height: 200 }, provider = flex) {
  return provider.computeLayout(tree, viewport, measure).rects;
}

function roundRect(rect) {
  const r = {};
  for (const key of ['x', 'y', 'width', 'height']) {
    r[key] = Math.round(rect[key] * 100) / 100;
  }
  return r;
}

function assertRect(actual, expected, msg = '') {
  for (const key of ['x', 'y', 'width', 'height']) {
    assert.ok(
      Math.abs(actual[key] - expected[key]) < 0.01,
      `${msg} ${key}: expected ${expected[key]}, got ${actual[key]} (${JSON.stringify(actual)})`
    );
  }
}

test('row justify-content space-between with padding', () => {
  const rects = layout({
    id: 'root',
    style: { width: 300, height: 50, padding: [0, 20], flexDirection: 'row', justifyContent: 'space-between' },
    children: [
      { id: 'a', style: { width: 50, height: 20 }, children: [] },
      { id: 'b', style: { width: 50, height: 20 }, children: [] }
    ]
  }, { width: 300, height: 50 });
  assertRect(rects.root, { x: 0, y: 0, width: 300, height: 50 });
  assertRect(rects.a, { x: 20, y: 0, width: 50, height: 20 });
  assertRect(rects.b, { x: 230, y: 0, width: 50, height: 20 });
});

test('flex grow with maxWidth clamping', () => {
  const rects = layout({
    id: 'root',
    style: { width: 300, height: 40, flexDirection: 'row' },
    children: [
      { id: 'a', style: { flexGrow: 1, maxWidth: 80, height: 40 }, children: [] },
      { id: 'b', style: { flexGrow: 1, height: 40 }, children: [] }
    ]
  }, { width: 300, height: 40 });
  assertRect(rects.a, { x: 0, y: 0, width: 80, height: 40 });
  assertRect(rects.b, { x: 80, y: 0, width: 220, height: 40 });
});

test('flex shrink distributes overflow proportionally', () => {
  const rects = layout({
    id: 'root',
    style: { width: 150, height: 30, flexDirection: 'row' },
    children: [
      { id: 'a', style: { width: 100, height: 30 }, children: [] },
      { id: 'b', style: { width: 100, height: 30 }, children: [] },
      { id: 'c', style: { width: 100, height: 30 }, children: [] }
    ]
  }, { width: 150, height: 30 });
  assertRect(rects.a, { x: 0, y: 0, width: 50, height: 30 });
  assertRect(rects.b, { x: 50, y: 0, width: 50, height: 30 });
  assertRect(rects.c, { x: 100, y: 0, width: 50, height: 30 });
});

test('wrap creates multiple lines with gap', () => {
  const rects = layout({
    id: 'root',
    style: { width: 210, height: 100, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    children: [
      { id: 'a', style: { width: 90, height: 30 }, children: [] },
      { id: 'b', style: { width: 90, height: 30 }, children: [] },
      { id: 'c', style: { width: 90, height: 30 }, children: [] }
    ]
  }, { width: 210, height: 100 });
  assertRect(rects.a, { x: 0, y: 0, width: 90, height: 30 });
  assertRect(rects.b, { x: 100, y: 0, width: 90, height: 30 });
  assertRect(rects.c, { x: 0, y: 40, width: 90, height: 30 });
});

test('column layout with padding, margin and gap', () => {
  const rects = layout({
    id: 'root',
    style: { width: 120, height: 200, padding: 10, gap: 6, flexDirection: 'column' },
    children: [
      { id: 'a', style: { height: 20, margin: { left: 5, right: 5, top: 4, bottom: 2 } }, children: [] },
      { id: 'b', style: { height: 30 }, children: [] }
    ]
  }, { width: 120, height: 200 });
  assertRect(rects.a, { x: 15, y: 14, width: 90, height: 20 });
  assertRect(rects.b, { x: 10, y: 42, width: 100, height: 30 });
});

test('percentage sizing, min/max clamping and absolute positioning', () => {
  const rects = layout({
    id: 'root',
    style: { width: 200, height: 100, flexDirection: 'column', position: 'relative' },
    children: [
      { id: 'pct', style: { position: 'absolute', left: '10%', top: 5, width: '50%', height: 20 }, children: [] },
      { id: 'corner', style: { position: 'absolute', right: 10, bottom: 10, width: 30, height: 20 }, children: [] },
      {
        id: 'row',
        style: { flexDirection: 'row', height: 30 },
        children: [
          { id: 'min', style: { width: 80, minWidth: 100, height: 30 }, children: [] },
          { id: 'cap', style: { flexGrow: 2, maxWidth: 60, height: 30 }, children: [] },
          { id: 'fill', style: { flexGrow: 1, height: 30 }, children: [] }
        ]
      }
    ]
  }, { width: 200, height: 100 });
  assertRect(rects.pct, { x: 20, y: 5, width: 100, height: 20 });
  assertRect(rects.corner, { x: 160, y: 70, width: 30, height: 20 });
  assertRect(rects.min, { x: 0, y: 0, width: 100, height: 30 });
  assertRect(rects.cap, { x: 100, y: 0, width: 60, height: 30 });
  assertRect(rects.fill, { x: 160, y: 0, width: 40, height: 30 });
});

test('block layout stacks children and stretches auto widths', () => {
  const rects = layout({
    id: 'root',
    style: { width: 200, height: 100, display: 'block' },
    children: [
      { id: 'a', style: { height: 30, margin: 4 }, children: [] },
      { id: 'b', style: { height: 40, width: 50 }, children: [] },
      { id: 'abs', style: { position: 'absolute', left: 1, top: 2, width: 10, height: 10 }, children: [] }
    ]
  }, { width: 200, height: 100 });
  assertRect(rects.a, { x: 4, y: 4, width: 192, height: 30 });
  assertRect(rects.b, { x: 0, y: 38, width: 50, height: 40 });
  assertRect(rects.abs, { x: 1, y: 2, width: 10, height: 10 });
});

test('display none produces zero rects for the whole subtree', () => {
  const rects = layout({
    id: 'root',
    style: { width: 200, height: 100, flexDirection: 'column' },
    children: [
      { id: 'visible', style: { height: 20 }, children: [] },
      {
        id: 'gone',
        style: { display: 'none', height: 20 },
        children: [{ id: 'gone-child', style: { height: 10 }, children: [] }]
      }
    ]
  }, { width: 200, height: 100 });
  assertRect(rects.visible, { x: 0, y: 0, width: 200, height: 20 });
  assertRect(rects.gone, { x: 0, y: 0, width: 0, height: 0 });
  assertRect(rects['gone-child'], { x: 0, y: 0, width: 0, height: 0 });
});

test('text measurement is injected and wraps in stretched columns', () => {
  const calls = [];
  const spy = {
    measure(text, style, maxWidth) {
      calls.push({ text, maxWidth });
      return measure.measure(text, style, maxWidth);
    }
  };
  const tree = {
    id: 'root',
    style: { width: 100, height: 200, padding: 10, flexDirection: 'column' },
    children: [
      {
        id: 'para',
        text: 'aaaa bbbb cccc dddd eeee',
        style: { fontSize: 10, lineHeight: 1.2 }
      }
    ]
  };
  const rects = flex.computeLayout(tree, { width: 100, height: 200 }, spy).rects;
  assert.ok(calls.length > 0);
  assert.ok(calls.some((c) => c.maxWidth === 80));
  assertRect(rects.para, { x: 10, y: 10, width: 80, height: 24 });
  assert.ok(rects.para.height > 12);
});

test('wrapped flex row contributes wrapped intrinsic height', () => {
  const rects = layout({
    id: 'root',
    style: { width: 200, height: 300, flexDirection: 'column' },
    children: [
      {
        id: 'wrap',
        style: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
        children: [
          { id: 'a', style: { width: 90, height: 20 }, children: [] },
          { id: 'b', style: { width: 90, height: 20 }, children: [] },
          { id: 'c', style: { width: 90, height: 20 }, children: [] }
        ]
      }
    ]
  }, { width: 200, height: 300 });
  assertRect(rects.wrap, { x: 0, y: 0, width: 200, height: 45 });
  assertRect(rects.c, { x: 0, y: 25, width: 90, height: 20 });
});

const nestedTree = {
  id: 'root',
  style: { width: 640, height: 400, padding: 12, gap: 10, flexDirection: 'column' },
  children: [
    {
      id: 'top',
      style: { height: 48, padding: [0, 12], gap: 8, alignItems: 'center', flexDirection: 'row' },
      children: [
        { id: 'logo', style: { width: 28, height: 28 }, children: [] },
        { id: 'title', text: 'Dashboard', style: { fontSize: 16, fontWeight: 700 } },
        { id: 'spacer', style: { flexGrow: 1 }, children: [] },
        { id: 'badge', text: 'beta', style: { padding: [4, 8], fontSize: 10 } }
      ]
    },
    {
      id: 'content',
      style: { flexGrow: 1, gap: 10, flexDirection: 'row' },
      children: [
        {
          id: 'sidebar',
          style: { width: 120, flexShrink: 0, flexDirection: 'column', gap: 6 },
          children: [
            { id: 'nav1', style: { height: 24 }, children: [] },
            { id: 'nav2', style: { height: 24 }, children: [] },
            { id: 'nav3', style: { height: 24 }, children: [] }
          ]
        },
        {
          id: 'main',
          style: { flexGrow: 1, flexBasis: 0, minWidth: 0, flexDirection: 'column', gap: 8 },
          children: [
            {
              id: 'paragraph',
              text: 'NDUI lays out text with an injected measurer and wraps long lines to the available width.',
              style: { fontSize: 11, lineHeight: 1.4 }
            },
            {
              id: 'cards',
              style: { flexDirection: 'row', gap: 8 },
              children: [
                { id: 'card1', style: { flexGrow: 1, flexBasis: 0, height: 60 }, children: [] },
                { id: 'card2', style: { flexGrow: 1, flexBasis: 0, height: 60 }, children: [] },
                { id: 'card3', style: { flexGrow: 1, flexBasis: 0, height: 60 }, children: [] }
              ]
            },
            {
              id: 'tags',
              style: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
              children: [
                { id: 'tag1', text: 'flex', style: { padding: [3, 6], fontSize: 10 } },
                { id: 'tag2', text: 'nine-slice', style: { padding: [3, 6], fontSize: 10 } },
                { id: 'tag3', text: 'clip', style: { padding: [3, 6], fontSize: 10 } },
                { id: 'tag4', text: 'events', style: { padding: [3, 6], fontSize: 10 } },
                { id: 'tag5', text: 'theme', style: { padding: [3, 6], fontSize: 10 } }
              ]
            }
          ]
        }
      ]
    }
  ]
};

test('nested layout matches serialized snapshot', () => {
  const rects = layout(nestedTree, { width: 640, height: 400 });
  const serialized = {};
  for (const key of Object.keys(rects).sort()) serialized[key] = roundRect(rects[key]);
  const snapshot = JSON.parse(
    readFileSync(new URL('./snapshots/layout-nested.json', import.meta.url), 'utf8')
  );
  assert.deepEqual(serialized, snapshot);
  assert.equal(jsonSerializable(rects), true);
});

function jsonSerializable(value) {
  return JSON.stringify(value) === JSON.stringify(JSON.parse(JSON.stringify(value)));
}

test('taffy provider matches the pure JS provider', () => {
  const cases = [
    nestedTree,
    {
      id: 'root',
      style: { width: 210, height: 100, flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 5 },
      children: [
        { id: 'a', style: { width: 90, height: 30 }, children: [] },
        { id: 'b', style: { width: 90, height: 30 }, children: [] },
        { id: 'c', style: { width: 90, height: 30, margin: 4 }, children: [] }
      ]
    },
    {
      id: 'root',
      style: { width: 300, height: 80, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
      children: [
        { id: 'a', style: { width: 60, height: 30, maxWidth: 50 }, children: [] },
        { id: 'b', style: { flexGrow: 1, height: 30, minWidth: 100 }, children: [] },
        { id: 'c', style: { flexGrow: 2, flexBasis: 40, height: 30 }, children: [] }
      ]
    },
    {
      id: 'root',
      style: { width: 150, height: 40, flexDirection: 'row' },
      children: [
        { id: 'a', style: { width: 100, height: 30 }, children: [] },
        { id: 'b', style: { width: 100, height: 30 }, children: [] }
      ]
    }
  ];
  for (const tree of cases) {
    const js = layout(tree, { width: tree.style.width, height: tree.style.height }, flex);
    const tf = layout(tree, { width: tree.style.width, height: tree.style.height }, taffyProvider);
    for (const id of Object.keys(js)) {
      assertRect(tf[id], js[id], `taffy mismatch for ${id}`);
    }
  }
});

test('taffy provider calls the injected text measurer', () => {
  const calls = [];
  const spy = {
    measure(text, style, maxWidth) {
      calls.push({ text, maxWidth });
      return measure.measure(text, style, maxWidth);
    }
  };
  const rects = taffyProvider.computeLayout(
    { id: 'root', style: { width: 120, height: 100, flexDirection: 'column' }, children: [
      { id: 'label', text: 'measured text', style: { fontSize: 12 } }
    ] },
    { width: 120, height: 100 },
    spy
  ).rects;
  assert.ok(calls.some((c) => c.text === 'measured text'));
  assert.equal(rects.label.width, 120);
});
