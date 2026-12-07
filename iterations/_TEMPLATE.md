# IT-XXX <迭代名称>

| 项 | 值 |
| --- | --- |
| 迭代编号 | IT-XXX |
| 日期 | YYYY-MM-DD |
| 起始版本 | `vX.Y`（只读，不改） |
| 开发目录 | `versions/vX.Z`（由 `./scripts/new-version.sh vX.Z` 生成） |
| 类型 | 功能增量 / 视觉调整 / 数据扩充 / 工程结构 |
| 状态 | 规划中 / 进行中 / 已完成 / 已废弃 |

## 1. 迭代目标

- 目标 1
- 目标 2

**达成标准**（可验证，逐条勾选）：

- [ ] 标准 1
- [ ] 标准 2

## 2. 非目标

本次刻意不做的事，避免范围蔓延：

- 

## 3. 变更范围（相对起始版本）

| 类型 | 新版本路径 | 相对起始版本的变化 |
| --- | --- | --- |
| 新增 | `versions/vX.Z/src/...` | 新增文件/组件 |
| 修改 | `versions/vX.Z/src/...` | 由 `vX.Y/src/...` 的哪个文件改来、改了什么 |
| 未改动 | `versions/vX.Z/public/` | 明确保护、不碰的部分 |

## 4. 数据与资产

- `src/data/cards.json`：新增/修改哪些卡（列出 id）
- `public/cards/`：新增或替换哪些图（列出文件名）
- 若替换配图 → `CARD_IMG_VER` 是否 +1：是（28 → ） / 否

## 5. 从旧版本复用了什么

| 复用对象 | 旧版本位置 | 复用方式 | 注意 |
| --- | --- | --- | --- |
|  | `vX.Y/src/...` | fork 自带 / 改造 |  |

## 6. 验证记录

- [ ] `cd versions/vX.Z && pnpm build` 通过（记录 module 数、产物体积）
- [ ] 目标路由/视图人工走查通过
- [ ] 截图归档至 `_archive/screenshots/`
- [ ] `versions/vX.Z/MANIFEST.json` 已生成

## 7. 退回方式

```bash
rm -rf versions/vX.Z              # 起始版本 vX.Y 从未被改动，无需回滚
./scripts/new-version.sh vX.Z     # 需要重来时重新 fork
```

## 8. 遗留与下一步

- 
