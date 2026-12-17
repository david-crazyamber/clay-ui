import { createH5ClayGLGlue } from './h5-claygl.js';
import { createH5WebGLGlue } from './h5-webgl.js';
import type { GlueLayer, H5GlueBaseOptions } from './h5-base.js';

export interface H5GlueOptions extends H5GlueBaseOptions {
  renderer?: 'webgl' | 'claygl';
}

export function createH5Glue(options: H5GlueOptions): GlueLayer {
  return options.renderer === 'claygl'
    ? createH5ClayGLGlue(options)
    : createH5WebGLGlue(options);
}
