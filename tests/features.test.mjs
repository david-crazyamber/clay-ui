import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkup, parseStyleText, FONT_SIZES } from '../packages/markup/dist/index.js';
import {
  createDefaultTextMeasurer,
  createUI,
  EASINGS,
  Tween,
  TweenManager,
  FONT_SIZES as CORE_FONT_SIZES
} from '../packages/core/dist/index.js';
import { createFlexLayoutProvider } from '../packages/layout-flex/dist/index.js';
import { MockBackend } from './helpers/mock-backend.mjs';

function createFakeGlue() {
  const backend = new MockBackend();
  const pointerListeners = new Set();
  return {
    backend,
    textMeasurer: createDefaultTextMeasurer(),
    async loadTexture(url) {
      return { __tex: url };
    },
    onPointer(callback) {
      pointerListeners.add(callback);
      return () => pointerListeners.delete(callback);
    },
    setViewport() {},
    reportCallback() {},
    emitPointer(event) {
      for (const listener of pointerListeners) listener(event);
    }
  };
}

const XML = `<screen id="root" style="width: 200px; height: 100px; flex-direction: column">
  <panel id="bar" style="width: 100px; height: 10px; opacity: 1; background-color: #000000" />
  <panel id="auto" style="height: 10px" />
  <panel id="bare" style="height: 10px" />
  <text id="t1" font="1">a</text>
  <text id="t12" style="font: 12">b</text>
</screen>`;

async function createLoadedNDUI() {
  const glue = createFakeGlue();
  const ndui = createUI({
    glue,
    layout: createFlexLayoutProvider(),
    width: 200,
    height: 100
  });
  await ndui.load('/ui/tween.xml', { readText: async () => XML });
  return { ndui, glue };
}

test('font tokens map levels 1-12 to 6px steps up to 72px', () => {
  assert.deepEqual(FONT_SIZES, {
    1: 6, 2: 12, 3: 18, 4: 24, 5: 30, 6: 36,
    7: 42, 8: 48, 9: 54, 10: 60, 11: 66, 12: 72
  });
  assert.deepEqual(CORE_FONT_SIZES, FONT_SIZES);
  assert.equal(parseStyleText('font: 4').fontSize, 24);
  const { root } = parseMarkup(XML);
  assert.equal(root.children[3].style.fontSize, 6);
  assert.equal(root.children[4].style.fontSize, 72);
  assert.throws(() => parseStyleText('font: 13'), /Invalid font level "13"/);
  assert.throws(() => parseMarkup('<screen><text font="0">x</text></screen>'), /Invalid font level/);
});

test('tween eases numeric props, completes, and drives layout through render time', async () => {
  const { ndui } = await createLoadedNDUI();
  let completed = 0;
  ndui.tween(
    'bar',
    { width: 200 },
    { duration: 100, easing: 'linear', onComplete: () => completed++ }
  );
  assert.equal(ndui.getRect('bar').width, 100);

  ndui.render({ time: 1000 });
  assert.equal(ndui.getRect('bar').width, 100);
  ndui.render({ time: 1050 });
  assert.equal(ndui.getNode('bar').style.width, 150);
  assert.equal(ndui.getRect('bar').width, 150);
  ndui.render({ time: 1100 });
  assert.equal(ndui.getNode('bar').style.width, 200);
  assert.equal(ndui.getRect('bar').width, 200);
  assert.equal(completed, 1);
  ndui.render({ time: 1200 });
  assert.equal(completed, 1);
  ndui.destroy();
});

test('tween supports percentages, colors, from, delay and stopTweens', async () => {
  const { ndui } = await createLoadedNDUI();
  ndui.setStyle('bar', { width: '50%' });
  ndui.tween('bar', { width: '100%' }, { duration: 100, easing: 'linear' });
  ndui.render({ time: 0 });
  ndui.render({ time: 50 });
  assert.equal(ndui.getNode('bar').style.width, '75%');
  assert.equal(ndui.getRect('bar').width, 150);
  ndui.render({ time: 100 });
  assert.equal(ndui.getNode('bar').style.width, '100%');

  ndui.tween('bar', { backgroundColor: '#ffffff' }, { from: { backgroundColor: '#000000' }, duration: 100, easing: 'linear' });
  ndui.render({ time: 100 });
  ndui.render({ time: 150 });
  assert.deepEqual(ndui.getNode('bar').style.backgroundColor, [0.5, 0.5, 0.5, 1]);
  ndui.render({ time: 200 });
  assert.deepEqual(ndui.getNode('bar').style.backgroundColor, [1, 1, 1, 1]);

  ndui.tween('auto', { width: 80 }, { from: { width: 0 }, duration: 100, delay: 50, easing: 'linear' });
  ndui.render({ time: 200 });
  ndui.render({ time: 250 });
  assert.equal(ndui.getNode('auto').style.width, 0);
  ndui.render({ time: 300 });
  assert.equal(ndui.getNode('auto').style.width, 40);

  ndui.tween('bar', { opacity: 0 }, { duration: 1000, easing: 'linear' });
  ndui.stopTweens('bar');
  ndui.render({ time: 400 });
  ndui.render({ time: 1400 });
  assert.equal(ndui.getNode('bar').style.opacity, 1);

  assert.throws(() => ndui.tween('bar', { width: 10 }, { from: { width: '50%' } }), /cannot interpolate/);
  assert.throws(() => ndui.tween('missing', { opacity: 0 }), /Unknown UINode id/);
  assert.throws(() => ndui.tween('bare', { width: 10 }), /pass options\.from/);
  ndui.destroy();
});

test('tween replaces conflicting properties on the same node', async () => {
  const { ndui } = await createLoadedNDUI();
  const first = ndui.tween('bar', { opacity: 0 }, { duration: 1000, easing: 'linear' });
  assert.equal(first.finished, false);
  ndui.tween('bar', { opacity: 0.5 }, { duration: 100, easing: 'linear' });
  assert.equal(first.finished, true);
  ndui.render({ time: 0 });
  ndui.render({ time: 50 });
  assert.equal(ndui.getNode('bar').style.opacity, 0.75);
  ndui.render({ time: 100 });
  assert.equal(ndui.getNode('bar').style.opacity, 0.5);
  ndui.destroy();
});

test('Tween handles easing, repeat/yoyo, loop and stop directly', () => {
  assert.equal(EASINGS.linear(0.5), 0.5);
  assert.equal(EASINGS.quadOut(1), 1);
  assert.ok(Math.abs(EASINGS.cubicInOut(0.5) - 0.5) < 1e-9);

  const values = [];
  const manager = new TweenManager();
  let completed = 0;
  const tween = manager.add(
    new Tween(
      { duration: 100, easing: EASINGS.linear, repeat: 1, yoyo: true, onComplete: () => completed++ },
      (p) => values.push(p)
    )
  );
  manager.update(50);
  manager.update(50);
  assert.deepEqual(values, [0.5, 1]);
  manager.update(50);
  assert.equal(values.at(-1), 0.5);
  manager.update(50);
  assert.equal(values.at(-1), 0);
  assert.equal(completed, 1);
  assert.equal(tween.finished, true);
  assert.equal(manager.size, 0);

  let loopTicks = 0;
  manager.add(
    new Tween({ duration: 100, loop: true, easing: EASINGS.linear }, () => loopTicks++)
  );
  manager.update(1000);
  assert.equal(loopTicks, 1);
  manager.update(50);
  assert.equal(loopTicks, 2);
  assert.equal(manager.size, 1);
  manager.clear();
  assert.equal(manager.size, 0);
});
