# ClayGL source (vendored inside @ndui/render-claygl)

Complete ClayGL engine `src/` tree used by this package (221 files), copied
into the package so `@ndui/render-claygl` is self-contained when published.

- Upstream: ClayGL by Yi Shen — https://github.com/pissang/claygl
- License: BSD 2-Clause (see `LICENSE`)
- Entry used for the bundle: `entry.js` (`Renderer`, `Shader`, `Mesh`,
  `Material`, `Geometry`, `Texture2D`)
- The prebuilt, minified ESM bundle lives one level up at
  `packages/render-claygl/vendor/claygl.js` and is what `src/claygl-backend.ts`
  imports.
- Rebuild the bundle from this source with `npm run vendor:claygl`.
- `packages/render-claygl/package.json` ships both `dist/` and `vendor/`, so
  consumers do not need any external ClayGL installation.
