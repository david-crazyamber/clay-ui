# Third-party notice: ClayGL

This package (`@ndui/render-claygl`) includes source code from ClayGL.

- Project: ClayGL
- Author / copyright: Copyright (c) 2014, Yi Shen
- Upstream: https://github.com/pissang/claygl
- License: BSD 2-Clause (full text in `vendor/source/LICENSE` and repository
  `THIRD_PARTY_LICENSES.md`)
- Vendored location: `vendor/source/src/` (complete upstream engine `src/`
  tree, 221 files)

Modifications made for NDUI:

- Copied the upstream ClayGL engine source into this package so the adapter is
  self-contained and does not depend on any external checkout.
- Added TypeScript declaration shims for the six entry modules imported by the
  adapter (`Renderer`, `Shader`, `Mesh`, `Material`, `Geometry`, `Texture2D`).
- Used only the subset of ClayGL needed by `claygl-backend.ts`; unused parts
  remain in `vendor/source/src/` and are tree-shaken/ignored by bundlers.

The rest of `@ndui/render-claygl` is original NDUI code under the MIT license
(see the repository `LICENSE`).
