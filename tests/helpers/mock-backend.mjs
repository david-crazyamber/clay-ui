export class MockBackend {
  constructor() {
    this.commands = [];
    this.viewport = null;
  }

  setViewport(viewport) {
    this.viewport = viewport;
    this.commands.push({ type: 'viewport', viewport });
  }

  beginFrame(frame) {
    this.commands.push({ type: 'beginFrame', viewport: frame.viewport, time: frame.time });
  }

  endFrame() {
    this.commands.push({ type: 'endFrame' });
  }

  drawQuad(cmd) {
    this.commands.push({ type: 'quad', ...cmd });
  }

  drawNineSlice(cmd) {
    this.commands.push({ type: 'nineSlice', ...cmd });
  }

  drawText(cmd) {
    this.commands.push({ type: 'text', ...cmd });
  }

  pushClip(rect) {
    this.commands.push({ type: 'pushClip', rect });
  }

  popClip() {
    this.commands.push({ type: 'popClip' });
  }

  createTexture(source) {
    return source;
  }

  destroyTexture() {}

  flush() {
    this.commands.push({ type: 'flush' });
  }

  ofType(type) {
    return this.commands.filter((c) => c.type === type);
  }

  reset() {
    this.commands = [];
  }
}
