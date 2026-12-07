# IT-033 移除详情面板的 KPI 四宫格

## 需求
> （截图框住面板里的 2×2 统计格）移除这个字段
> 追问后确认：**整个 KPI 四宫格全部移除**

## 移除内容
面板里原本有一块 2×2 的统计格：`001 卡牌编号 / 347 正文字数 / 3 标签 / 10 同类卡牌`。

1. **JSX**（`MindView.tsx`）：删掉整个 `<div className="mv-kpis">`（含 `.map` 出来的四个 `.mv-kpi`）。
2. **无用派生**：删掉 `const chars = ...`（只为「正文字数」服务，拼 6 个字段算长度）。
3. **图标常量**：删掉 `KPI_ICONS`（no / text / tag / stack 四个内联 SVG），面板已无引用。
4. **CSS**（`MindView.css`）：
   - `.mv-kpis` / `.mv-kpi` / `:nth-child` 分隔线 / `.mv-kpi-icon` / `.mv-kpi-num` / `.mv-kpi-label` 整段删；
   - 三处分组选择器里摘掉 `.mv-kpis`：`.mono .mv-panel .mv-info-box, .mv-quote-box`（深孔玻璃）、
     `.mono` 的 2px 圆角组、以及单独的 `.mono .mv-kpis` 边框色与 `.mono .mv-kpi-icon` 染色；
   - 注释「三块内容玻璃（信息条 / KPI 格 / 引文块）」改回「两块」。

## 保留
- 头部的 `编号 001` 徽章仍在（截图里 `001` 的另一个出处），所以「编号」信息没丢；
- `groupOfCard` 仍在用（面板面包屑的「思维模型 · 通用思维模型」那段），只删了它的「同类卡牌」计数用途；
- `selected.tags` 仍在卡片底部渲染成标签胶囊。

## 间距
删掉后顺序变成：标题 → 英文名 → 徽章+外链 → 信息条（`margin-bottom 18`）→ `.mv-sec`（`padding 18 0` + 上发丝线）。
实测信息条到「概念」标题 36px，与「概念→核心解析」等小节间距同为 36px，节奏一致，不需要补丁。
第一块 `.mv-sec` 的上发丝线正好接在信息条下方，充当分区线，不再需要 KPI 那块凹槽。

## 实测
- 1600×1000 / 1280×860，思维模型 `mm_001`、心理学 `确认偏误`：面板 DOM 中无 `.mv-kpis`，`概念` 紧接信息条；
- `tsc --noEmit` 通过；`pnpm build` 通过（CSS 52 kB）。
- `v1.0/`、`versions/v1.1/` 自检 0 改动。
