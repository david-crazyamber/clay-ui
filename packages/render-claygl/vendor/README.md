# Vendored ClayGL bundle

`claygl.js` is a minified ESM bundle of the ClayGL modules used by
`@ndui/render-claygl`:

- `Renderer`
- `Shader`
- `Mesh`
- `Material`
- `Geometry`
- `Texture2D`

The complete ClayGL source used to build this bundle lives inside this
package at `vendor/source/` (entry: `vendor/source/entry.js`, license:
`vendor/source/LICENSE`, BSD-2-Clause). `@ndui/render-claygl` ships both
`dist/` and `vendor/`, so consumers get ClayGL automatically.

Rebuild the bundle with:

```sh
npm run vendor:claygl
```

The bundle is committed so consumers do not need to run the build step.
