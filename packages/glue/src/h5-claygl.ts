import { ClayGLRenderBackend } from '@ndui/render-claygl';
import { createH5GlueFromBackend, type GlueLayer, type H5GlueBaseOptions } from './h5-base.js';

export function createH5ClayGLGlue(options: H5GlueBaseOptions): GlueLayer {
  const backend = new ClayGLRenderBackend({
    canvas: options.canvas,
    clearColor: options.clearColor,
    dpr: options.dpr,
    antialias: options.antialias,
    autoClear: options.autoClear
  });
  return createH5GlueFromBackend(backend, options.canvas, options.dpr);
}
