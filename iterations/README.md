# iterations/ — exoBrain 迭代方案管理

本目录只放**方案与约定**，不放可执行代码。代码按版本隔离在容器根的 `vX.Y/` 目录里，
一次迭代 = 一个新版本目录 + 一份方案文档。

```
iterations/
├── README.md                        本文件：隔离模型、编号规则、命名、复用与回滚约定
├── _TEMPLATE.md                     新迭代方案模板（复制后改名）
└── IT-001-项目结构归一与版本目录建立.md  第 1 次迭代
```

## 1. 核心模型：版本目录制

| 层 | 位置 | 规则 |
| --- | --- | --- |
| 旧版本（代码） | `v1.0/`（容器根） | 旧项目本体，冻结后只读，位置不动 |
| 新版本（代码） | `versions/v1.1/`、`versions/v1.2/`、… | 后续所有迭代产物只落在这里，一个迭代一个目录 |
| 迭代（文档） | `iterations/IT-00N-*.md` | 跨版本时间线，记录「哪个版本因何改动」 |
| 工具 | `scripts/` | fork 新版本、生成清单 |
| 归档 | `_archive/` | 截图、一次性产物，不进任何版本目录 |

新迭代的开工动作永远是 **fork**，不是原地改：

```bash
./scripts/new-version.sh v1.1      # 源版本 v1.0 → 产物 versions/v1.1（自动装依赖 + 生成清单）
```

`new-version.sh` 的目标固定为 `versions/<版本号>/`，同名目录存在就直接拒绝，
所以已冻结的版本在物理上不可能被新版本篡改。

## 2. 编号与命名

| 对象 | 规则 | 示例 |
| --- | --- | --- |
| 版本目录 | `versions/v<主>.<次>`（v1.0 例外，在容器根），全小写 | `versions/v1.1`、`versions/v2.0` |
| 迭代方案 | `IT-<三位序号>-<中文短标题>.md`，序号递增不复用 | `IT-002-响应式与键盘导航.md` |
| 卡牌 id | `<学科前缀>_<三位编号>`，编号一经发布不复用 | `psych_005`、`mm_111`、`mck_032` |
| 脚本 | `<动词>-<对象>.sh` / `.mjs` | `new-version.sh` |

版本号语义：**主版本**变动 = 数据契约或架构变更（`CardData` 结构、路由形态、视图模型）；
**次版本**变动 = 单次迭代的功能/视觉增量。

## 3. 复用约定（新版本怎么用旧版本的东西）

1. **fork 即全量复用。** `new-version.sh` 会把旧版本的 `src/ public/` 与全部配置原样带到新版本目录，
   新版本从第一天起就带着旧版本的全部能力，不需要「从旧方案里挑代码」。
2. **只读参照。** 旧版本目录是这一版行为的唯一事实来源；对照实现时直接打开 `v1.0/src/...` 读，
   **不要**把旧文件拷进新版本目录形成第二份。
3. **禁止跨版本引用。** 新版本的 `src/**` 不得出现 `../../v1.0/...`、`../v1.1/...` 之类的相对路径引用，
   也不得把旧版本目录加进 `tsconfig` 的 `include`。版本之间只有「复制来源」关系，没有运行时依赖。
4. **改契约要升主版本。** 改 `src/types.ts` 的 `CardData` 字段、改路由形态 → 新版本号用 `v2.0`，
   并在方案里写明迁移方式。
5. **数据与配图纪律**（跨版本不变）：
   - 卡内容唯一真源 `src/data/cards.json`，卡 id 不复用；
   - 替换任何 `public/cards/*.jpg` 后 `src/lib/cardImage.ts` 的 `CARD_IMG_VER` 必须 +1；
   - 新学科色相登记进 `src/data/index.ts` 的 `DISCIPLINE_HUE`，否则回落 200。

## 4. 方案文档必备内容

每份 `IT-00N-*.md` 必须写清（模板已给出骨架）：

- 起始版本 / 开发目录（例：`v1.0` 只读 → fork 出 `versions/v1.1` 开发）
- 迭代目标与**非目标**（防止范围蔓延）
- 变更范围：新增 / 修改 / 未改动，逐项列路径（写新版本路径 + 相对旧版本的变化）
- 从旧版本复用了什么、改动了什么
- 验证记录（`pnpm build` 结果、人工走查、截图归档位置、清单是否生成）
- 如何退回（删新目录 / 从旧版本重新 fork）

## 5. 回滚

版本目录制下回滚极其简单 —— 旧版本目录从未被改过：

```bash
rm -rf versions/v1.1                 # 丢弃失败的新版本（v1.0 与其它版本完好无损）
./scripts/new-version.sh v1.1        # 需要重来时，重新 fork
```

单文件找旧实现：直接在 `v1.0/src/...` 里看，拷进当前开发版本后把来源写进方案文档。

## 6. 完整性校验

每个版本目录自带 `MANIFEST.json`（逐文件 sha256，不含 `node_modules` / `dist`）：

```bash
cd v1.0 && node -e '
const m=require("./MANIFEST.json"),fs=require("fs"),c=require("crypto");
let bad=0;
for(const f of m.files){const b=fs.readFileSync(f.path);
  if(b.length!==f.bytes||c.createHash("sha256").update(b).digest("hex")!==f.sha256){bad++;console.log("MISMATCH",f.path);}}
console.log(bad?"损坏 "+bad:"✓ 全部一致 "+m.files.length+" 个文件");'
```

清单可随时刷新：`node scripts/gen-manifest.mjs v1.0 v1.0`
