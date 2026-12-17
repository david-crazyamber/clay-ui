# WeChat minigame example

- Entry: `game.js` (bundled output should replace the source path in `game.json` / project settings).
- Canvas: `wx.createCanvas()` (main canvas + offscreen canvases for text rasterization).
- Input: `@ndui/input-minigame` wraps `wx.onTouchStart/Move/End/Cancel`.
- Layout: `@ndui/layout-flex` (pure JS, no WASM).
- Optional Taffy WASM path: load the TaffyJS browser/embind build with `WXWebAssembly.instantiate(path, imports)` and pass the runtime module to `createTaffyLayoutProvider(runtime)`.

Bundle `examples/weapp/game.js` or `examples/douyin/game.js` with your preferred ESM bundler (Vite, esbuild, or the minigame toolchain) so the `@ndui/*` workspace packages and `examples/minigame-demo.js` are resolved into the game bundle. The H5 demo uses `examples/h5-*` as reference for the same API surface.
