# ClayGL source

`@ndui/render-claygl` imports the ClayGL engine modules directly from source
under `vendor/source/src/` (Renderer, Shader, Mesh, Material, Geometry,
Texture2D and their dependencies) instead of publishing a prebuilt opaque
bundle.

- Source: `vendor/source/src/` (complete ClayGL engine source, 221 files)
- License: `vendor/source/LICENSE` (BSD 2-Clause, Copyright Yi Shen)
- Upstream: https://github.com/pissang/claygl

Because the adapter references the source modules directly, bundlers see every
ClayGL file in the module graph (and in build stats/treemap output), and
tree-shaking can remove unused parts.

See `NOTICE.md` in this directory for the formal third-party notice and modification list.
