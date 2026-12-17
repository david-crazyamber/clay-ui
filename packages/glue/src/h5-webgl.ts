import { WebGLRenderBackend } from '@ndui/render-webgl';
import { createH5GlueFromBackend, type GlueLayer, type H5GlueBaseOptions } from './h5-base.js';

export function createH5WebGLGlue(options: H5GlueBaseOptions): GlueLayer {
  const backend = new WebGLRenderBackend({
    canvas: options.canvas,
    clearColor: options.clearColor,
    dpr: options.dpr,
    antialias: options.antialias,
    autoClear: options.autoClear
  });
  return createH5GlueFromBackend(backend, options.canvas, options.dpr);
}
