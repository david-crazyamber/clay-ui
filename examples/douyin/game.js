// Douyin minigame entry (source). Bundle with your toolchain before loading.
import hudXml from '../shared/minigame.xml?raw';
import { bootMinigameDemo } from '../minigame-demo.js';

const platform = typeof tt !== 'undefined' ? tt : undefined;
const info = platform && platform.getSystemInfoSync ? platform.getSystemInfoSync() : {};
const screenWidth = info.windowWidth || 375;
const screenHeight = info.windowHeight || 667;
const dpr = info.pixelRatio || 1;

bootMinigameDemo({
  platform,
  createCanvas: () => platform.createCanvas(),
  screenWidth,
  screenHeight,
  dpr,
  readHudXml: async () => hudXml
}).then((demo) => {
  const frame = () => {
    demo.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
});
