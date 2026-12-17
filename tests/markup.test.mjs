import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMarkup,
  parseStyleText,
  parseXML,
  loadMarkup
} from '../packages/markup/dist/index.js';
import {
  createDefaultTextMeasurer,
  createNDUI
} from '../packages/core/dist/index.js';
import { createFlexLayoutProvider } from '../packages/layout-flex/dist/index.js';
import { MockBackend } from './helpers/mock-backend.mjs';

const XML_SAMPLE = `<?xml version="1.0"?>
<!-- HUD sample -->
<screen id="root" style="flex-direction: column; padding: 8px; gap: 4px">
  <panel id="panel" src="assets/panel.png" nine-slice="8" style="height: 40px; padding: 4px">
    <button
      id="btn"
      src="assets/btn.png"
      hover-src="assets/btn-hover.png"
      pressed-src="assets/btn-pressed.png"
      selected-src="assets/btn-selected.png"
      nine-slice="6"
      style="flex-grow: 1; flex-direction: row; align-items: center; justify-content: center"
      on-click="castFireball"
    >
      <text id="label" style="color: #ffffff; font-size: 12px; font-weight: 700">Fireball</text>
    </button>
  </panel>
  <button id="slot" src="assets/slot.png" selected-src="assets/slot-selected.png" selected="true" style="height: 24px; position: relative" on-click="useSlot">
    <text id="slot-count" style="position: absolute; right: 2px; bottom: 1px; font-size: 10px">3</text>
  </button>
  <panel id="hidden" visible="false" pointer-events="none" style="opacity: 0.5">
    <text id="echo" style="padding: 2px 4px">A &amp; B</text>
    <text id="hidden-text" text="from attribute" />
  </panel>
</screen>`;

test('XML parser handles declarations, comments, entities, self-closing tags and errors', () => {
  const root = parseXML(`<?xml version="1.0"?><!-- c --><root a="1 &amp; 2" b='x'><item /><item>hi &lt;there&gt;</item><![CDATA[<raw>]]></root>`);
  assert.equal(root.tag, 'root');
  assert.equal(root.attrs.a, '1 & 2');
  assert.equal(root.attrs.b, 'x');
  assert.equal(root.children.length, 2);
  assert.equal(root.children[0].tag, 'item');
  assert.equal(root.children[1].text, 'hi <there>');
  assert.equal(root.text, '<raw>');

  assert.throws(() => parseXML('<root><a></root>'), /does not match/);
  assert.throws(() => parseXML('<root a=1/>'), /must be quoted/);
  assert.throws(() => parseXML('<root>'), /unclosed element/);
  assert.throws(() => parseXML('<root attr="1" attr="2"/>'), /duplicate attribute/);
  assert.throws(() => parseXML('<root/><extra/>'), /trailing content/);
});

test('style parser supports dimensions, edges, colors and enums', () => {
  const style = parseStyleText(
    'width: 50%; height: auto; padding: 1px 2px 3px 4px; margin: 4px 6px; gap: 2px; flex-direction: row; background-color: rgba(4, 8, 18, 0.68); color: #fff; font-size: 12px; font-weight: 800; line-height: 1.3; text-align: center'
  );
  assert.equal(style.width, '50%');
  assert.equal(style.height, 'auto');
  assert.deepEqual(style.padding, [1, 2, 3, 4]);
  assert.deepEqual(style.margin, [4, 6]);
  assert.equal(style.gap, 2);
  assert.equal(style.flexDirection, 'row');
  assert.equal(style.backgroundColor, 'rgba(4, 8, 18, 0.68)');
  assert.equal(style.color, '#fff');
  assert.equal(style.fontSize, 12);
  assert.equal(style.fontWeight, 800);
  assert.equal(style.lineHeight, 1.3);
  assert.equal(style.textAlign, 'center');
  assert.throws(() => parseStyleText('unknown-prop: 1px'), /Unknown style property/);
  assert.throws(() => parseStyleText('display: gridy'), /Invalid value/);
  assert.throws(() => parseStyleText('width: wat'), /Invalid width/);
  assert.throws(() => parseStyleText('gap'), /Invalid style declaration/);
});

test('parseMarkup maps tags, style, textures, states, actions and flags', () => {
  const parsed = parseMarkup(XML_SAMPLE);
  assert.equal(parsed.root.id, 'root');
  assert.equal(parsed.root.style.flexDirection, 'column');
  assert.deepEqual(parsed.root.style.padding, 8);
  assert.equal(parsed.root.style.gap, 4);

  const panel = parsed.root.children[0];
  assert.equal(panel.texture, 'assets/panel.png');
  assert.equal(panel.nineSlice, 8);
  assert.equal(panel.style.height, 40);

  const btn = panel.children[0];
  assert.equal(btn.texture, 'assets/btn.png');
  assert.deepEqual(btn.states.hover, { texture: 'assets/btn-hover.png' });
  assert.deepEqual(btn.states.pressed, { texture: 'assets/btn-pressed.png' });
  assert.deepEqual(btn.states.selected, { texture: 'assets/btn-selected.png' });
  assert.equal(btn.nineSlice, 6);
  assert.equal(btn.actions.click, 'castFireball');
  assert.equal(btn.style.flexGrow, 1);

  const label = btn.children[0];
  assert.equal(label.text, 'Fireball');
  assert.equal(label.style.color, '#ffffff');
  assert.equal(label.style.fontSize, 12);

  const slot = parsed.root.children[1];
  assert.equal(slot.selected, true);
  assert.deepEqual(slot.states.selected, { texture: 'assets/slot-selected.png' });
  assert.equal(slot.actions.click, 'useSlot');
  assert.equal(slot.children[0].style.position, 'absolute');
  assert.equal(slot.children[0].style.right, 2);

  const hidden = parsed.root.children[2];
  assert.equal(hidden.visible, false);
  assert.equal(hidden.pointerEvents, 'none');
  assert.equal(hidden.style.opacity, 0.5);
  assert.equal(hidden.children[0].text, 'A & B');
  assert.equal(hidden.children[1].text, 'from attribute');

  assert.deepEqual(parsed.textures, [
    'assets/panel.png',
    'assets/btn.png',
    'assets/btn-hover.png',
    'assets/btn-pressed.png',
    'assets/btn-selected.png',
    'assets/slot.png',
    'assets/slot-selected.png'
  ]);

  const autoId = parseMarkup('<screen style="padding: 2px"><box /><box /></screen>');
  assert.equal(autoId.root.id, '__auto_1');
  assert.notEqual(autoId.root.children[0].id, autoId.root.children[1].id);
  assert.throws(
    () => parseMarkup('<screen id="a"><box id="a" /></screen>'),
    /Duplicate element id/
  );
});

test('loadMarkup reads through injected readText', async () => {
  const calls = [];
  const parsed = await loadMarkup('/ui/hud.xml', {
    readText: async (location) => {
      calls.push(location);
      return XML_SAMPLE;
    }
  });
  assert.deepEqual(calls, ['/ui/hud.xml']);
  assert.equal(parsed.root.id, 'root');
});

function createFakeGlue() {
  const backend = new MockBackend();
  let textureId = 0;
  const calls = {
    textures: [],
    viewports: [],
    callbacks: [],
    pointerSubscribed: 0,
    pointerUnsubscribed: 0
  };
  const pointerListeners = new Set();
  const callbackListeners = new Set();
  let unsubscribed = false;
  const glue = {
    backend,
    textMeasurer: createDefaultTextMeasurer(),
    async loadTexture(url) {
      calls.textures.push(url);
      return { __tex: url, id: ++textureId };
    },
    onPointer(callback) {
      calls.pointerSubscribed++;
      pointerListeners.add(callback);
      return () => {
        if (pointerListeners.delete(callback)) calls.pointerUnsubscribed++;
      };
    },
    setViewport(viewport) {
      calls.viewports.push(viewport);
    },
    reportCallback(message) {
      calls.callbacks.push(message);
      for (const listener of callbackListeners) listener(message);
    },
    onCallback(handler) {
      callbackListeners.add(handler);
      return () => callbackListeners.delete(handler);
    },
    emitPointer(event) {
      for (const listener of pointerListeners) listener(event);
    },
    get unsubscribed() {
      return unsubscribed;
    }
  };
  return { glue, calls, backend };
}

const pointer = (type, x, y, extra = {}) => ({
  type,
  x,
  y,
  pointerId: 1,
  button: 0,
  timeStamp: 1,
  pointerType: 'mouse',
  ...extra
});

test('NDUI.load reads XML via library, resolves textures through glue, and computes layout', async () => {
  const { glue, calls, backend } = createFakeGlue();
  const ndui = createNDUI({
    glue,
    layout: createFlexLayoutProvider(),
    width: 200,
    height: 100
  });

  const result = await ndui.load('/ui/hud.xml', {
    readText: async () => XML_SAMPLE
  });

  assert.equal(ndui.loaded, true);
  assert.equal(result.root.id, 'root');
  assert.deepEqual(calls.textures, [
    '/ui/assets/panel.png',
    '/ui/assets/btn.png',
    '/ui/assets/btn-hover.png',
    '/ui/assets/btn-pressed.png',
    '/ui/assets/btn-selected.png',
    '/ui/assets/slot.png',
    '/ui/assets/slot-selected.png'
  ]);
  assert.deepEqual(result.textures.get('assets/panel.png'), { __tex: '/ui/assets/panel.png', id: 1 });
  assert.equal(ndui.getTexture('assets/panel.png').__tex, '/ui/assets/panel.png');
  assert.equal(ndui.getTexture('/ui/assets/panel.png').__tex, '/ui/assets/panel.png');
  assert.ok(calls.viewports.some((v) => v.width === 200 && v.height === 100));

  const panelRect = ndui.getRect('panel');
  assert.deepEqual(panelRect, { x: 8, y: 8, width: 184, height: 40 });
  const btnRect = ndui.getRect('btn');
  assert.equal(btnRect.x, 12);
  assert.equal(btnRect.y, 12);
  assert.equal(btnRect.width, 176);
  assert.equal(btnRect.height, 32);
  assert.equal(ndui.getNode('label').text, 'Fireball');
  assert.equal(ndui.getNode('hidden').visible, false);
  assert.equal(ndui.getRect('hidden').width, 0);

  // Selected state layered over base texture, and class toggles it
  const slotSelectedTex = ndui.getTexture('assets/slot-selected.png');
  assert.equal(ndui.getResolvedStyle('slot').texture, slotSelectedTex);
  ndui.setSelected('slot', false);
  assert.equal(ndui.getResolvedStyle('slot').texture, ndui.getTexture('assets/slot.png'));

  // Render goes to glue backend
  backend.reset();
  assert.equal(ndui.render({ force: true, time: 1 }), true);
  assert.equal(backend.ofType('beginFrame').length, 1);
  assert.equal(backend.ofType('endFrame').length, 1);
  assert.ok(backend.ofType('quad').length > 0);
  assert.equal(ndui.render(), false);
  assert.equal(backend.ofType('quad').length > 0, true);

  // Resize propagates to layout and glue viewport
  ndui.resize(300, 150, 2);
  ndui.layout();
  assert.equal(ndui.getRect('panel').width, 284);
  assert.equal(calls.viewports.at(-1).width, 300);
  assert.equal(calls.viewports.at(-1).dpr, 2);

  ndui.destroy();
  assert.equal(calls.pointerUnsubscribed, 1);
  assert.equal(ndui.loaded, false);
});

test('NDUI routes XML action callbacks through glue to the example and back to UI', async () => {
  const { glue, calls, backend } = createFakeGlue();
  const ndui = createNDUI({
    glue,
    layout: createFlexLayoutProvider(),
    width: 200,
    height: 100
  });
  await ndui.load('/ui/hud.xml', { readText: async () => XML_SAMPLE });

  // Example registers a callback receiver on glue
  glue.onCallback(({ action, event }) => {
    if (action === 'castFireball') {
      ndui.setText('label', `Cast:${event.currentTarget.id}`);
      ndui.setStyle('root', { opacity: 0.5 });
    }
  });

  const btn = ndui.getRect('btn');
  const x = btn.x + btn.width / 2;
  const y = btn.y + btn.height / 2;
  glue.emitPointer(pointer('down', x, y));
  glue.emitPointer(pointer('up', x, y));

  assert.equal(calls.callbacks.length, 1);
  assert.equal(calls.callbacks[0].action, 'castFireball');
  assert.equal(calls.callbacks[0].event.currentTarget.id, 'btn');
  assert.equal(calls.callbacks[0].event.target.id, 'label');
  assert.equal(ndui.getNode('label').text, 'Cast:btn');
  assert.equal(ndui.getResolvedStyle('root').style.opacity, 0.5);

  // Render reflects the updated text
  backend.reset();
  ndui.render({ force: true, time: 2 });
  const texts = backend.ofType('text');
  assert.ok(texts.some((t) => t.text === 'Cast:btn'));

  // Hovering a button with hover-src shows hover texture; selected state on slot persists while hovered
  const slot = ndui.getRect('slot');
  const sx = slot.x + slot.width - 4;
  const sy = slot.y + slot.height / 2;
  glue.emitPointer(pointer('move', sx, sy));
  assert.equal(ndui.getState('slot'), 'hover');
  assert.equal(
    ndui.getResolvedStyle('slot').texture,
    ndui.getTexture('assets/slot-selected.png')
  );
  const b2 = ndui.getRect('btn');
  glue.emitPointer(pointer('move', b2.x + b2.width / 2, b2.y + b2.height / 2));
  assert.equal(
    ndui.getResolvedStyle('btn').texture,
    ndui.getTexture('assets/btn-hover.png')
  );
});

test('NDUI action message includes pointer metadata for drag actions', async () => {
  const { glue, calls } = createFakeGlue();
  const xml = `<screen id="root" style="padding: 10px">
    <panel id="pad" style="width: 100px; height: 100px" on-pointer-down="dragStart" on-pointer-move="dragMove" on-pointer-up="dragEnd" />
  </screen>`;
  const ndui = createNDUI({ glue, layout: createFlexLayoutProvider(), width: 120, height: 120 });
  await ndui.load('/pad.xml', { readText: async () => xml });
  const seen = [];
  glue.onCallback(({ action, event }) => {
    seen.push(`${action}:${event.pointerId}:${Math.round(event.x)},${Math.round(event.y)}`);
    if (action === 'dragStart') ndui.setPointerCapture(event.pointerId, 'pad');
    if (action === 'dragEnd') ndui.releasePointerCapture(event.pointerId);
  });
  glue.emitPointer(pointer('down', 30, 30, { pointerId: 7 }));
  glue.emitPointer(pointer('move', 90, 80, { pointerId: 7 }));
  glue.emitPointer(pointer('up', 90, 80, { pointerId: 7 }));
  assert.deepEqual(seen, ['dragStart:7:30,30', 'dragMove:7:90,80', 'dragEnd:7:90,80']);
  assert.equal(calls.callbacks.length, 3);
});
