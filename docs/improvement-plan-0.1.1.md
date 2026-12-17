# NDUI 0.1.1 改进计划

来源：`docs/review-as-user.md` 的使用者意见 + 项目负责人逐条决策。

## 决策汇总

| 意见 | 决策 |
|---|---|
| 1. 没有动画 | **做**：集成 tweener，NDUI 自带补间驱动 |
| 2. 文本太弱 | **部分做**：不做富文本；预定义 12 级字号 token（`font="1".."12"`，6px 一档到 72px） |
| 3. 动态内容手写 | 本轮不做 |
| 4. 状态只能换纹理 | 本轮不做 |
| 5. 小游戏未上真机 | 本轮不做，后续迭代 |
| 6. 无调试工具 | 本轮不做 |
| 未发 npm | **做**：各包补齐公开发布配置 |

## 改动项

### 1. 字体级别 token

- 定义 12 级字号：6px 一档，第 N 级 = N×6px（1=6px, 2=12px, 3=18px … 12=72px）。
- XML 写法：`<text font="3">` 或 `style="font: 3"`，解析为 `fontSize: 18`。
- 非法级别（非 1-12）报错：`Invalid font level "13" (expected 1-12)`。
- 导出 `FONT_SIZES`（`@ndui/markup`、`@ndui/core` 均可引用）。
- 精确像素的 `font-size: 14px` 继续可用。

### 2. 动画（tween）集成

- `@ndui/core` 新增零依赖 `tween.ts`：
  - 缓动：`linear / quadIn / quadOut / quadInOut / cubicIn / cubicOut / cubicInOut / backOut / bounceOut / elasticOut`，也接受自定义函数。
  - 支持时长、延迟、重复、yoyo、`onUpdate`、`onComplete`、中途 `stop()`。
- `NDUI` 新增 API：
  - `ndui.tween(id, props, options)`：补间样式属性（`opacity`、`width`/`height`/`left`/`top` 等数值或百分比、`gap`、`flexGrow`、`backgroundColor`/`color` 颜色）。
  - 同一节点同一属性上的新补间会替换旧补间，不同属性可并行。
  - `render({ time })` 自动推进补间（`time` 为毫秒时间戳，默认 `Date.now()`）；`load()` / `destroy()` 清空补间。
  - `ndui.stopTweens(id?)` 停止指定节点或全部补间。
- 目标值支持相对/绝对数值、百分比（起止同为百分比）、颜色字符串或 RGBA 数组；起点优先取节点样式，其次取合并主题/状态后的解析样式，也可用 `options.from` 指定。

### 3. npm 发布与版本号

- 版本号统一 `0.1.0` → `0.1.1`（根包 + 全部 `@ndui/*` 包 + 包间依赖）。
- 各 `@ndui/*` 包加入 `publishConfig: { "access": "public" }`（scoped 包公开发布必需）。
- 根包保持 `private: true`（monorepo 根不发布），子包全部可发布。
- 新增 `npm run publish:packages`（先构建，再按拓扑顺序 `npm publish --access public`，支持 `--dry-run` 预演）。
- 更新 `package-lock.json` 与版本号一致。

### 4. 文档与验证

- README、`docs/user-guide.html` 更新字体级别、tween API、发布说明；移除「没有动画」的过时限制描述。
- 新增测试：字体 token 解析与非法值、tween 数值/百分比/颜色/延迟/替换/停止/自动驱动。
- 验证：`npm test`（build + 边界检查 + 包体预算 + node:test）、各包 `npm pack --dry-run`。
