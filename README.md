# exoBrain

高密度知识卡牌 Web 应用（React 18 + TypeScript + Vite 5）。仓库按**版本目录**组织：
每个版本是一个自包含、可独立运行的项目目录，新迭代从上一版 fork 出独立目录。

当前唯一在用的版本是 `versions/v1.2`（1435 卡 / 17 学科 / 轮盘 + 脑图 + 博物馆三个视图）。

**线上地址：https://exobrain-app.github.io/**

## 部署（GitHub Pages）

推 `main` 即自动构建发布，不需要本地打包：

```
push main → .github/workflows/pages.yml
          → pnpm install + pnpm build（versions/v1.2）
          → 上传 dist → GitHub Pages
```

- 构建环境：pnpm `11.7.0`（与本地 `node_modules/.modules.yaml` 一致）/ Node `22`
- 仓库名是 `exobrain-app.github.io`（用户站），站点挂在**根路径** `/`，所以 `VITE_BASE=/`；
  `vite.config.ts` 读这个值设 `base`，源码里引用 public 资源一律走 `import.meta.env.BASE_URL`
  （写死 `/moon.jpg` 这类绝对路径在 Pages 上必 404）
- 如果换回普通项目仓库（`/<repo>/` 子路径），workflow 会自动按仓库名注入前缀，无需手改
- 路由是 `HashRouter`，深链天然不需要 404 回退页
- 想在本地复现线上构建：`cd versions/v1.2 && VITE_BASE=/ pnpm build`

```
exoBrain/                      ← 容器根：只放版本目录 + 文档 + 工具 + 归档
├── package.json               容器级转发器：pnpm dev/build/preview → 版本目录
├── versions/                  版本存放区：后续所有迭代都在这里
│   ├── README.md              该区规则（一个迭代一个目录）
│   └── v1.2/                  当前版本（唯一在用的目录）
├── iterations/                迭代方案文档（跨版本，按编号递增）
│   ├── README.md              编号 / 命名 / 复用 / 隔离约定
│   ├── _TEMPLATE.md           方案模板
│   └── IT-001-….md            历次方案
├── scripts/
│   ├── run.mjs                容器级启动器（挑版本 + 调 vite/tsc）
│   ├── new-version.sh         从已有版本 fork 出 versions/vX.Y
│   └── gen-manifest.mjs       为版本目录生成逐文件 sha256 清单
├── mockups/                   设计稿（IT-034 详情页视觉统一，html + 标注图）
├── _archive/frozen/           v1.0 / v1.1 源码快照（tar.gz，仅存档，不参与运行）
└── .workbuddy/                工具脚本与探针（非项目资产）
```

## 隔离规则（为什么这样放）

1. **一个版本 = 一个目录。** `versions/v1.2/` 里能看到这个版本的每一行代码，不依赖外部目录。
2. **验收过的版本只读。** 新代码一律写进 `versions/` 下的新目录，`new-version.sh` 会拒绝覆盖同名版本。
3. **文档在容器层。** `iterations/` 跨版本，记录「哪个版本因为什么改了什么」，不在版本目录内散落。
4. **归档不进版本。** 截图、一次性分析产物放 `_archive/`，不污染任何版本目录。

## 常用命令

**在容器根即可启动**（根 `package.json` 只是转发器，会挑版本目录执行）：

```bash
pnpm dev                        # 启动最新版本 → http://localhost:5180
pnpm build                      # 构建最新版本 → 该版本的 dist/
pnpm preview                    # 预览最新版本的 dist
pnpm versions                   # 列出所有版本及依赖状态
```

也可以直接进版本目录（等价，最直观）：

```bash
cd versions/v1.2 && pnpm dev
```

迭代相关：

```bash
./scripts/new-version.sh v1.3                          # fork 新版本 → versions/v1.3
cp iterations/_TEMPLATE.md iterations/IT-00N-<短标题>.md  # 写方案
node scripts/gen-manifest.mjs versions/v1.2 v1.2       # 刷新某版本清单
```

## 版本表

| 版本 | 位置 | 状态 | 内容 |
| --- | --- | --- | --- |
| v1.0 / v1.1 | `_archive/frozen/` | 已归档（源码快照） | 旧项目本体与首个迭代，已被 v1.2 完全取代 |
| v1.2 | `versions/v1.2/` | 在用 | 轮盘 + 脑图 + 博物馆三视图，1435 卡 / 17 学科 |

## 打不开 / 白屏怎么办

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `ERR_PNPM_NO_PKG_MANIFEST: No package.json found` | 在容器根跑命令，但 `package.json` 在版本目录内 | 根 `package.json` 已做转发，直接 `pnpm dev` 即可；或 `cd versions/v1.2 && pnpm dev` |
| `localhost:5180` 能开、`127.0.0.1:5180` 打不开 | Vite 默认只绑 IPv6 回环 `[::1]`，浏览器/预览面板走 IPv4 就连不上 | 已修：`vite.config.ts` 设 `server.host: '::'`（双栈），`127.0.0.1` 与 `::1` 同时可用 |
| 页面全白、控制台报 404 `/src/main.tsx` | 直接双击 `index.html`（`file://`）打开，Vite 需要 http 服务 | 用 `pnpm dev`，或 `pnpm build` 后 `pnpm preview` |
| `localhost:5180` 连不上 | 没有服务在跑，或端口被占用（非 strictPort，vite 会顺延到 5181） | 看终端打印的 Local 地址；`pnpm versions` 确认依赖状态 |
| 某个版本报缺依赖 | 版本目录被复制/移动过，`node_modules` 内记录的是旧绝对路径 | 进该版本目录 `pnpm install`（`new-version.sh` 已自动处理） |

## 注意

- 根 `package.json` **只做命令转发**，没有依赖；`pnpm install` 请在版本目录内执行。
- `pnpm-workspace.yaml` 在每个版本目录内，`versions/` 自身不是工程目录。
- 复制或移动版本目录后 `node_modules` 内的路径记录会失效，必须在新目录内重新 `pnpm install`
  （`new-version.sh` 已自动处理）。
- `new-version.sh` 的源版本缺省取「版本号最大者」；`--dry-run` 只看计划不落盘，`--no-install` 跳过装依赖。
