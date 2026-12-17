# Contributing

## 开发环境

- Node.js ≥ 22.20（`@taffyjs/wasm` 测试依赖）
- `npm install`
- 生成 PNG 素材需要系统提供 `rsvg-convert`（librsvg）

常用命令：

```sh
npm run build         # tsc 编译所有 workspace 包
npm test              # build + 边界检查 + 包体报告 + node:test
npm run check         # core 边界检查 + gzip 包体报告
npm run dev           # 启动 H5 示例开发服务器
npm run build:examples
npm run assets        # SVG -> PNG
```

## 约束

- `packages/core/src` 禁止直接引用平台 / 渲染 API（`window`、`document`、`gl.`、`WebGL*`、`canvas`、`wx.`、`tt.`、`requestAnimationFrame` 等）。`node tools/check-boundaries.mjs` 在 CI / `npm test` 中检查。
- 包体预算见 `docs/plan.md` 与 `tools/size-report.mjs`；超出预算需要说明理由并调整基线。
- 新增公共接口需在 `docs/api.md` 同步文档；布局 / 渲染 / 输入接口的破坏性变更请先以 issue / RFC 讨论。
- 布局与 Taffy 的语义对齐由 `tests/layout.test.mjs` 中的 parity 用例保护；修改 `@ndui/layout-flex` 后请确保两者一致。
- 文本测量保持可注入：核心与 Provider 不得绕过 `TextMeasurer`。
- 素材同时提交 SVG 源文件与生成的 PNG。

## 测试

- `tests/core.test.mjs`：样式 / 主题 / 脏标记 / 渲染命令顺序 / 命中与裁剪 / 事件捕获冒泡与指针捕获 / 资源缓存。
- `tests/markup.test.mjs`：XML 解析、样式解析、XML → UINode、`NDUI.load` 纹理解析与布局、胶水层回调/动作路由。
- `tests/layout.test.mjs`：Flexbox / Block / 文本换行 / 快照 / 与 Taffy Provider 的一致性。
- `tests/input.test.mjs`：小游戏输入归一化与坐标缩放。

H5 示例（WebGL 与 ClayGL）需要无头 Chrome 实机验证交互与视觉；可按需用 CDP 驱动点击 / 拖拽 / 截图。

## 提交

遵循 Conventional Commits，例如 `feat(core): ...`、`fix(layout-flex): ...`、`docs: ...`。
