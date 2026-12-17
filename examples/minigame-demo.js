import { createNDUI } from '@ndui/core';
import { createFlexLayoutProvider } from '@ndui/layout-flex';
import { createMinigameGlue } from '@ndui/glue/minigame';

/**
 * Minigame shell (WeChat / Douyin): instantiates the NDUI core library and the
 * platform glue layer, loads the XML HUD through NDUI, and forwards callbacks
 * to the business layer. Bundle before loading in a minigame project.
 */
export async function bootMinigameDemo(options) {
  const {
    platform,
    createCanvas,
    screenWidth,
    screenHeight,
    dpr = 1,
    readHudXml
  } = options;

  const glue = createMinigameGlue({
    platform,
    createCanvas,
    screenWidth,
    screenHeight,
    dpr,
    clearColor: '#070d1b'
  });

  const ndui = createNDUI({
    glue,
    layout: createFlexLayoutProvider(),
    width: screenWidth,
    height: screenHeight,
    dpr
  });

  let clicks = 0;
  glue.onCallback(({ action }) => {
    if (action === 'tap') {
      clicks++;
      ndui.setText('counter', `Taps: ${clicks}`);
    }
  });

  await ndui.load('minigame.xml', {
    readText: readHudXml ?? (async () => {
      throw new Error('Pass readHudXml to supply the bundled minigame.xml text');
    })
  });

  ndui.render({ force: true, time: Date.now() });

  return {
    ndui,
    glue,
    render: () => ndui.render({ time: Date.now() }),
    destroy: () => {
      ndui.destroy();
      glue.destroy();
    }
  };
}
