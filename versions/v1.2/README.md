# v1.2 — exoBrain 当前版本

React 18 + TypeScript + Vite 5 单页应用。1435 张知识卡牌 / 17 个学科，
三个视图：**学科轮盘**（初始页）、**脑图**（下钻）、**博物馆**（全库平铺）。

## 快速开始

```bash
cd versions/v1.2
pnpm install    # 依赖随目录复制，通常无需重装
pnpm dev        # http://localhost:5180
pnpm build      # tsc -b && vite build → dist/
pnpm preview
```

## 路由

| 路径 | 视图 | 说明 |
| --- | --- | --- |
| `/` | `views/HomeView` | 弧形学科轮盘 + 信息栏；右上角「博物馆视图」开关 |
| `/view/mind?d=<学科>` | `views/MindView` | 分类胶囊列 + 曲线扇出的知识点列；`&card=<id>` 可直接开卡 |
| `*` | — | 通配重定向回 `/`（旧版 `/view/archive`、`/view/stream` 等书签由此回收） |

博物馆不是独立路由：它是盖在首页之上的一层（`.hv.is-museum`），关掉即回轮盘，槽位状态不丢。

## 本目录结构

```
versions/v1.2/
├── MANIFEST.json      自检清单：逐文件 sha256 + 统计
├── index.html         Vite HTML 入口（字体外链）
├── package.json       依赖与 dev / build / preview 脚本
├── vite.config.ts     端口 5180、host '::'（双栈，127.0.0.1 与 ::1 都通）
├── src/
│   ├── main.tsx       HashRouter 路由表 + 常驻跨页转场 NavFx
│   ├── index.css      字体栈 / 纸面底（仅此两项，材质令牌下沉到各视图）
│   ├── types.ts       CardData 数据契约
│   ├── components/    CardPanel（详情卡，两视图共用）/ CoreOrb（点阵球）
│   │                  MindScene（线框地形）/ MoonArt / NavFx（转场遮罩）
│   ├── views/         HomeView / MindView / Museum（各带同名 .css）
│   ├── lib/           useSlotWheel（槽位滚轮）/ useElementSize（舞台读数）
│   │                  navFx（转场）/ models3d（地形几何）/ searchEngines（外链）
│   ├── data/          cards.json（唯一真源）+ index / disciplines / groups
│   └── styles/        glass.css（玻璃材质令牌）/ mono.css（次级页 HUD 令牌）
└── public/            exoBrain_logo.png / favicon.png / moon.jpg
```

## 本版本的内容事实

- 1435 张卡 / 17 学科：思维 111、统计 110、医学 105、管理 102、经济 96、心理 96、
  计算机 93、项目 90、逻辑 88、社会 83、传播 82、历史 78、系统 72、创新 72、
  哲学 70、兵法 55、麦肯锡 32
- 学科色相登记在 `src/data/index.ts` 的 `DISCIPLINE_HUE`，未登记学科回落 200
- 分类分组由 `src/data/groups.ts` 计算：先按 `category` 前缀合并，再按 `GROUP_MERGE` 收主干

## 改动纪律

- 卡内容只改 `src/data/cards.json`，卡 id 一经发布不复用；标题 ≤14 字（叶子单行）
- 分类名**不得含「·」**——`groupsOf()` 按这个字符切前缀
- 视觉数值（几何、模糊、色相）在各自视图的 `.css` 里维护，别在组件内联
- `useElementSize` 是三个视图共用的尺寸源：判定档位（wide / compact / phone）必须与 CSS 媒体查询同条件

## 校验完整性

```bash
node -e '
const m=require("./MANIFEST.json"),fs=require("fs"),c=require("crypto");
let bad=0;
for(const f of m.files){const b=fs.readFileSync(f.path);
  if(b.length!==f.bytes||c.createHash("sha256").update(b).digest("hex")!==f.sha256){bad++;console.log("MISMATCH",f.path);}}
console.log(bad?"损坏 "+bad:"✓ 全部一致 "+m.files.length+" 个文件");'
```

（在 `versions/v1.2/` 目录内执行；改动源码后先 `node ../../scripts/gen-manifest.mjs . v1.2` 刷新清单。）

迭代方案与版本演进说明见上层：[`../README.md`](../README.md)、[`../../iterations/`](../../iterations/)。
