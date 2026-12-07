# IT-048 上线 GitHub Pages

> 目标：代码进 `exobrain01/exobrain-site`，并做到「push main 即发布」，线上可访问。

## 结论

线上地址 **https://exobrain01.github.io/exobrain-site/**（HTTPS 强制开）
仓库 https://github.com/exobrain01/exobrain-site（public，因为 Pages 免费版要公开仓库）

## 仓库结构决策

容器根的版本目录制原样保留，**没有**把 `versions/v1.2` 提到根 —— 版本目录是这个项目的组织约定，为了部署方便去重构它属于本末倒置。CI 只在子目录里工作。

`.gitignore` 挡掉四类：`node_modules/`（依赖）、`dist/` `*.tsbuildinfo`（构建产物）、
`.workbuddy/`（本机代理脚本与探针，含绝对路径，且是本地工具不是项目资产）、
`_archive/` `mockups/`（旧版快照 356K + 设计稿 2.2M，与站点运行无关）。
最终 98 个文件 / 3.6MB，其中 `src/data/cards.json` 2.7MB 是内容本体，必须进仓库。

## 子路径是本次唯一的真问题

Pages 的仓库站点挂在 `/<repo>/` 下，而项目里三处资源写的是根绝对路径：

| 位置 | 改前 | 改后 |
| --- | --- | --- |
| `components/MoonArt.tsx` | `/moon.jpg` | `${import.meta.env.BASE_URL}moon.jpg` |
| `views/HomeView.tsx` | `/exoBrain_logo.png` | 同上 |
| `views/MindView.tsx` | `/exoBrain_logo.png` | 同上 |

- `vite.config.ts` 加 `base: process.env.VITE_BASE || '/'`；CI 传 `VITE_BASE=/${{ github.event.repository.name }}/`
- 新增 `src/vite-env.d.ts`：`import.meta.env` 的类型，不加则 `tsc -b` 报 TS2339（`vite/client` 的类型没被引入）
- `index.html` 里的 `/favicon.png` 和 `/src/main.tsx` 不用改，Vite 构建时会按 base 重写
- CSS 里全是 `data:` URI 内联 noise，没有 `url(/...)`，不用动

路由是 `HashRouter`，所以**不需要** 404 回退页，深链 `#/view/mind?d=…` 直接可用。

## 工作流（`.github/workflows/pages.yml`）

```
push main / 手动触发
  → checkout
  → pnpm/action-setup@v4 version 11.7.0（与本地 node_modules/.modules.yaml 记录一致，锁文件 9.0 是它写的）
  → setup-node@v4 node 22 + cache: pnpm（cache-dependency-path 指 versions/v1.2/pnpm-lock.yaml）
  → pnpm install --frozen-lockfile（工作目录 versions/v1.2）
  → configure-pages@v5（enablement: true，Pages 被关掉时自愈）
  → pnpm build（VITE_BASE 注入）
  → upload-pages-artifact@v3 path=versions/v1.2/dist
  → deploy-pages@v4
```

`concurrency.cancel-in-progress: false`：取消正在跑的 Pages 发布会让环境锁住，后一次直接失败。

## 授权踩坑（重要）

连接器的 GitHub 令牌是 **GitHub App 用户令牌**，只有读权限：
`get_me` / `search` 通，`POST /user/repos` 直接 **403 Resource not accessible by integration**。
本机也没有 `gh`，钥匙串里那条是 `sevenwoood` 的，进不了 `exobrain01`。

于是走设备授权（`client_id=178c6fc778ccc68e1d6a`，scope `repo workflow read:org`），但两次失败：

1. 第一次：后台轮询进程被回收，设备码 15 分钟内失效 → `expired_token`
2. 第二次：`github.com/login/oauth/access_token` 被本机代理 **502**（同一时间 `api.github.com` 是 200）
3. 第三次网络恢复后成功，scope `read:org,repo,workflow`

令牌写入 **macOS 钥匙串**（`host=github.com` + `username=exobrain01`，与 sevenwoood 那条并存），
remote 用 `https://exobrain01@github.com/...` 带用户名，保证 git 取到正确那条。
临时文件 `/tmp/gh_token.txt` 用完即删，仓库里没有任何凭据。

**注意**：`git push` 仍会被本机代理间歇性 502（`Empty reply from server` / `CONNECT tunnel failed`），
这是网络层问题不是配置问题，重试即可。改单个文件时更稳的办法是走 Contents API（本次 README 就这么提交的）。

## 验收

- 工作流两次运行均 `success`（首次 push + README 文档更新），build 8 步、deploy 3 步全绿
- 线上首页：17 学科条目、月面图与 logo 均 `naturalWidth > 0`、素材请求 0 失败、控制台 0 错误
- 线上脑图：9 个分类胶囊、10 个知识点、地形 canvas 已绘制、详情卡正常打开（标题「反向思考」）
- 线上博物馆：1435 块瓦片，与本地子路径构建截图**逐像素同版**
- `https_enforced: true`、`build_type: workflow`、`homepage` 已指向线上地址、8 个 topics
- 合并策略：只留 squash + rebase，禁止 merge commit，合并后自动删分支

## 没做（有意）

- 没上自定义域名：`*.github.io` 自带 HTTPS 且零配置，加域名要 DNS + CNAME + 证书等待，属于额外需求
- 没把 `cards.json` 拆 chunk：字段全被 UI 使用，拆了只改加载时序不减体积，会把首屏推向骨架屏（同 IT-047 的判断）
- 没加 `404.html`：HashRouter 不需要
