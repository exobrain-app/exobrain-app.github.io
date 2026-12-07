# IT-045 网站 logo 与版权落款

## 需求

- 用 `exoBrain_logo.png` 作为网站 logo
- 为页面下角找到合适位置标注 `© 2026 Sevenwood.L`

## logo 处理

原图 2016×864 RGBA，透明底白色圆体字，四周留白很大（文字实际 bbox 131,273–1888,533）。

1. 用 CDP canvas 按 alpha 裁掉留白 → `public/exoBrain_logo.png`，1758×261（6.74:1）
2. 取首字母 `e` 的 alpha 列区间（131–359），合成到 256×256 深色方底 → `public/favicon.png`
3. `index.html` 加 `<link rel="icon" type="image/png" sizes="256x256" href="/favicon.png" />`

### 挂载位置

| 位置 | 实现 | 尺寸 |
| --- | --- | --- |
| 首页顶栏 | `.hv-brand-name` 文字改成 `<img class="hv-brand-logo">` | 148×22（手机 118） |
| 详情页顶栏 | `.mv-crumb` 最左端加 `.mv-brand-logo-link`（点击回轮盘） | 104×16（手机 84） |

图片没有文字盒，`text-shadow` 无效 —— 发光统一改 `drop-shadow(0 0 14px rgba(255,255,255,.24))`。
详情页 logo 右侧加 1px 发丝竖线与返回键分开：两个都是链接，不能读成同一组按钮。

## 版权落款

独立在 HUD 之外 —— 手机档会把整层 `.hv-hud` / `.mv-hud` 隐藏，落款必须一直可见。

| 页面 | 宽屏 | 窄屏 |
| --- | --- | --- |
| 首页 | 右下 `right:32px / bottom:20px`，落在月面暗部 | 左下 `left:16px / bottom:10px`，右下是月亮亮面，字压环形山纹理上读不清 |
| 详情页 | 右下 `right:28px / bottom:24px`，在下取景括号（bottom:60px）下方的空带 | 右下 `right:16px / bottom:10px`，列表 `padding-bottom:28px` 已留出空位 |

字号 9.5~10px / JetBrains Mono / 0.06~0.16em 字距，颜色 50% 白。

**暗晕是必须的**：首页右下是月面亮缘、详情页右下是地形网格，纯淡字会被纹理吞掉。
`text-shadow: 0 1px 9px rgba(4,5,6,.96), 0 0 18px rgba(4,5,6,.82)` 只在字面周围压出可读区，不铺底栏、不动网格。

## 验证

- 1600 / 820 / 390（首页）、1600 / 1024 / 390（详情页）：logo 均加载成功（`naturalWidth > 0`），版权可见，`overflowX = 0`
- 手机首页版权 3 倍放大实拍可读；详情页版权压在列表底部但落在既有 padding 内，不遮最后一行
- favicon 256×256，`tsc -b` + `pnpm build` 通过，`dist/` 含两份资源
- v1.0 / v1.1 零改动
