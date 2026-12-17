# ClayGL source (vendored inside @ndui/render-claygl)

Complete ClayGL engine `src/` tree used by this package (221 files), copied
into the package so `@ndui/render-claygl` is self-contained when published.

- Upstream: ClayGL by Yi Shen — https://github.com/pissang/claygl
- License: BSD 2-Clause (see `LICENSE`)
- `@ndui/render-claygl` imports the needed modules directly from
  `vendor/source/src/` (see `../../src/claygl-backend.ts`), so ClayGL is part
  of the source-level module graph during bundling.
- `packages/render-claygl/package.json` ships both `dist/` and `vendor/`, so
  consumers do not need any external ClayGL installation.
