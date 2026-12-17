import { createH5WebGLGlue } from '@ndui/glue/webgl';
import { bootDemo } from '../shared/demo';

const canvas = document.getElementById('stage') as HTMLCanvasElement | null;
if (!canvas) throw new Error('Missing #stage canvas');

const dpr = Math.min(window.devicePixelRatio || 1, 2);
const glue = createH5WebGLGlue({ canvas, clearColor: '#070d1b', dpr });
bootDemo('webgl', glue);
