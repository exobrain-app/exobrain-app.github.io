# IT-049 · 域名迁移：exobrain01 → exobrain-app

## 目标

把线上地址从 `https://exobrain01.github.io/exobrain-site/` 换成不带仓库路径的
`https://exobrain-app.github.io/`。

## 为什么拿不到 exobrain.github.io

`*.github.io` 不是可申请的资源，它只是**账号用户名的镜像**：

- `<用户名>.github.io` 唯一来源 = 账号 login
- login 全局唯一、先到先得，GitHub **不出售、不接受申请**
- 空闲账号**不会被回收**（仅商标侵权投诉成立或违规封号才释放）

`exobrain` 这个 login 早已被他人注册（`GET /users/exobrain` → 200，0 仓库、无资料，典型占位号），
所以 `exobrain.github.io` 永远指向那个账号。8 个主流 TLD（.com/.dev/.app/.io/.ai/.co/.net/.org）
也全部被注册，品牌名 `exobrain` 本身已被抢光。

结论：只能换 login（保留 `exobrain` 词干 + 后缀），或买变体域名（`.design` / `.studio` / `.tech` 等仍空）。

## 最终方案

改 login 为 `exobrain-app`（`GET /users/exobrain-app` → 404，确认可用）。
GitHub 用户站的根地址要求**仓库名必须是 `<login>.github.io`**，所以顺带把仓库
`exobrain-site` → `exobrain-app.github.io`，地址从 `/exobrain-site/` 子路径搬到根路径。

## 改动清单

| 位置 | 改动 |
|---|---|
| GitHub 账号 | login `exobrain01` → `exobrain-app`（网页 Settings → admin → Change username，**API 与 CLI 均不支持改 login**） |
| GitHub 仓库 | `PATCH /repos/{owner}/exobrain-site` → `name: exobrain-app.github.io` |
| `.github/workflows/pages.yml` | `VITE_BASE` 从 `/${{仓库名}}/` 改为条件式：仓库名以 `.github.io` 结尾注入 `/`，否则 `/<repo>/` |
| `README.md` | 线上地址 + base 规则说明 |
| macOS 钥匙串 | `host=github.com, username=exobrain01` → `username=exobrain-app`（token 值不变） |
| `git remote` | 指向 `exobrain-app/exobrain-app.github.io.git` |
| git 身份 | `user.name` / `user.email` 改为 `exobrain-app` / `exobrain-app@users.noreply.github.com` |

## 关键坑

**`VITE_BASE: /${{ github.event.repository.name }}/` 在用户站上是错的。**
原写法动态取仓库名，仓库改成 `exobrain-app.github.io` 后会注入 `/exobrain-app.github.io/`，
`base` 变成这个假前缀 → 所有 `/assets/*`、`/moon.jpg` 全部 404。

修正：

```yaml
VITE_BASE: ${{ endsWith(github.event.repository.name, '.github.io') && '/' || format('/{0}/', github.event.repository.name) }}
```

保留条件式而非直接写死 `/`，是为了将来换回普通项目仓库时不用再改 workflow。

## 过程注意

- **改 login 会让旧 Pages 立刻 404**（`exobrain01.github.io/*` 不做重定向；仓库 URL 才有 301）
- GitHub Actions 的 expression 支持 `endsWith` / `format`，可用于这类路径判断
- Token 绑定 user id 而非 login，改 login 后**原 token 继续有效**；但 credential helper 按
  `host + username` 匹配，必须把钥匙串条目的 username 一起迁移，否则 push 会认证失败
- Pages 配置（build_type: workflow）在改仓库名后保留，`html_url` 自动更新为 `https://exobrain-app.github.io/`

## 验证

```
https://exobrain-app.github.io/                     200
/assets/index-*.js                                  200
/assets/index-*.css                                 200
/moon.jpg  /exoBrain_logo.png  /favicon.png         200
首页 HTML 内资源路径                                 /assets/...（根路径，无 /exobrain-app.github.io/ 前缀）
exobrain01.github.io/exobrain-site/                 404（预期）
Actions run #4                                      success
```

## 遗留

- 若将来要 `exobrain.*` 独立域名，可用变体：`.design` / `.studio` / `.tech` / `.top` / `.run`
  （已验 DNS 无解析）；绑定时需加 `CNAME` 文件 + 改 DNS，`base` 保持 `/` 不用动
