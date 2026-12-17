# Douyin minigame example

- Entry: `game.js` — bundling is required before loading in the Douyin developer tool.
- Canvas: `tt.createCanvas()`, input via `tt.onTouchStart/Move/End/Cancel` through `@ndui/input-minigame`.
- Layout: `@ndui/layout-flex` (pure JS, no WASM; preferred on iOS where SIMD WASM may be restricted).
- Optional Taffy WASM path: load a non-SIMD build with `TTWebAssembly.instantiate(path, imports)` and pass it to `createTaffyLayoutProvider(runtime)`.
