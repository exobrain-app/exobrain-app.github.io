# versions/ — 新版本存放区

**后续每一次迭代的代码都放在这里，一个迭代一个目录。**

| 位置 | 是什么 | 能不能改 |
| --- | --- | --- |
| `versions/v1.2/` | 当前在用版本 | ✅ 只改这一个 |
| `versions/v1.3/` … | 后续迭代产物 | ✅ 只改当前开发的那一个 |
| `../_archive/frozen/` | v1.0 / v1.1 源码快照（tar.gz） | ❌ 仅存档，不参与运行 |

容器根不再放任何版本目录：唯一入口就是这里。旧版本已归档成 tar.gz ——
它们跟当前版本没有任何文件系统层面的交叉，需要对照时解开看即可，不需要 cd 进去跑。

## 规则

1. **一个迭代一个目录**，命名 `v<主>.<次>`（`v1.1`、`v1.2`、`v2.0`）。主版本变动 = 数据契约/架构变更。
2. **只增不改**：验收后的版本目录不再改动；下次迭代从它 fork 新目录。
3. **不留半成品**：失败的版本直接 `rm -rf`，不存在「改坏的中间态」污染别人。
4. **每个目录自包含**：`src/ public/ 配置` 齐全，`cd` 进去即可 `pnpm dev`，不依赖其它版本目录。
5. **禁止跨版本引用**：`versions/vX.Y/src/**` 不得 `import '../../versions/vA.B/...'`。

## 生成新版本

```bash
cd ..                                    # 回到容器根
./scripts/new-version.sh v1.3            # 从最新版本 fork → versions/v1.3
./scripts/new-version.sh v1.3 v1.2       # 指定源版本
./scripts/new-version.sh v1.3 --dry-run  # 只看计划，不落盘
```

脚本会：复制 `src/ public/ 配置`（排除 `node_modules` `dist` 清单）→ 在新目录 `pnpm install`
→ 生成 `MANIFEST.json`。同名目录已存在则直接拒绝。

## 开发与退回

```bash
cd versions/v1.2 && pnpm dev      # http://localhost:5180
```

配套方案文档在 [`../iterations/`](../iterations/)，每个版本对应一份 `IT-00N-*.md`。
