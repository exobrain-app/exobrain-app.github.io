#!/usr/bin/env bash
#
# 开启新版本（fork）—— 版本目录制的核心工具
# ----------------------------------------------------------------
# 把某个已冻结的版本整体复制成新版本，新版本放在 versions/ 下独立开发，
# 已验收的版本（versions/ 里已有的目录）永不改动。
#
# 用法：
#   ./scripts/new-version.sh v1.3                 # 从最新版本 fork 出 versions/v1.3
#   ./scripts/new-version.sh v1.3 v1.2            # 指定源版本
#   ./scripts/new-version.sh v1.3 --no-install    # 只复制，不装依赖
#   ./scripts/new-version.sh v1.3 --dry-run       # 只打印计划，不落盘
#
# 行为：
#   1. 目标固定落在 versions/<版本号>/，同名目录存在则拒绝执行
#   2. 源版本可为 versions/ 内的任一版本（缺省取版本号最大者）
#   3. 复制源码与配置，排除 node_modules / dist / 清单 / 缓存
#   4. 在新目录内 pnpm install（node_modules 记录绝对路径，复制后必须重装）
#   5. 生成新版本的 MANIFEST.json 自检清单
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSIONS="$ROOT/versions"
cd "$ROOT"

TARGET_NAME=""
SOURCE_NAME=""
DO_INSTALL=1
DRY_RUN=0

for arg in "$@"; do
  case "$arg" in
    --no-install) DO_INSTALL=0 ;;
    --dry-run)    DRY_RUN=1 ;;
    -*)           echo "✗ 未知参数：$arg" >&2; exit 1 ;;
    v[0-9]*)      ;;
    *)            echo "✗ 版本号需形如 v1.1，收到：$arg" >&2; exit 1 ;;
  esac
done

# 位置参数：目标版本 [源版本]
for arg in "$@"; do
  case "$arg" in
    -*) continue ;;
    *)  if [[ -z "$TARGET_NAME" ]]; then TARGET_NAME="$arg"
        elif [[ -z "$SOURCE_NAME" ]]; then SOURCE_NAME="$arg"; fi ;;
  esac
done

if [[ -z "$TARGET_NAME" ]]; then
  echo "用法: $0 <目标版本> [源版本] [--no-install] [--dry-run]" >&2
  echo "  例如: $0 v1.3            # 从最新版本 fork 出 versions/v1.3" >&2
  echo "        $0 v1.3 v1.2       # 指定源版本 v1.2" >&2
  exit 1
fi

mkdir -p "$VERSIONS"

# ---------- 解析源版本 ----------
if [[ -n "$SOURCE_NAME" ]]; then
  if   [[ -d "$VERSIONS/$SOURCE_NAME" ]]; then SOURCE="$VERSIONS/$SOURCE_NAME"
  elif [[ -d "$ROOT/$SOURCE_NAME"     ]]; then SOURCE="$ROOT/$SOURCE_NAME"
  else echo "✗ 找不到源版本：$SOURCE_NAME（应位于 versions/）" >&2; exit 1
  fi
else
  SOURCE=""
  SOURCE_NAME=""
  for d in "$ROOT"/v[0-9]* "$VERSIONS"/v[0-9]*; do
    [[ -d "$d" ]] || continue
    b="$(basename "$d")"
    if [[ -z "$SOURCE_NAME" ]] || [[ "$(printf '%s\n%s\n' "$SOURCE_NAME" "$b" | sort -V | tail -1)" == "$b" ]]; then
      SOURCE_NAME="$b"
      SOURCE="$d"
    fi
  done
  if [[ -z "$SOURCE" ]]; then
    echo "✗ 没有任何版本可供复制" >&2
    exit 1
  fi
fi

TARGET="$VERSIONS/$TARGET_NAME"

if [[ -e "$TARGET" ]]; then
  echo "✗ 目标版本已存在，拒绝覆盖：versions/$TARGET_NAME" >&2
  echo "  已冻结的版本不可被改写；新迭代请换新版本号（v1.2 / v1.3 …）" >&2
  exit 1
fi

echo "→ 源版本：${SOURCE#$ROOT/}"
echo "→ 目标位：versions/$TARGET_NAME"

if [[ "$DRY_RUN" == "1" ]]; then
  echo ""
  echo "[dry-run] 将要执行："
  echo "  1) rsync ${SOURCE#$ROOT/}/ → versions/$TARGET_NAME/（排除 node_modules、dist、MANIFEST.json）"
  [[ "$DO_INSTALL" == "1" ]] && echo "  2) cd versions/$TARGET_NAME && pnpm install"
  echo "  3) node scripts/gen-manifest.mjs versions/$TARGET_NAME $TARGET_NAME"
  echo "[dry-run] 未落盘。"
  exit 0
fi

rsync -a \
  --exclude 'node_modules/' \
  --exclude 'dist/' \
  --exclude '.vite/' \
  --exclude 'MANIFEST.json' \
  --exclude '.DS_Store' \
  --exclude 'tsconfig.tsbuildinfo' \
  "$SOURCE"/ "$TARGET"/

if [[ "$DO_INSTALL" == "1" ]]; then
  echo "→ 安装依赖（node_modules 内部记录绝对路径，复制后必须重装）"
  ( cd "$TARGET" && CI=1 pnpm install --config.confirmModulesPurge=false >/dev/null 2>&1 \
      && echo "✓ 依赖安装完成" \
      || echo "! 依赖安装失败，请手动执行：cd versions/$TARGET_NAME && pnpm install" )
else
  echo "! 已跳过依赖安装，开发前请执行：cd versions/$TARGET_NAME && pnpm install"
fi

node "$ROOT/scripts/gen-manifest.mjs" "$TARGET" "$TARGET_NAME"

echo ""
echo "✓ versions/$TARGET_NAME 已就绪（源版本 ${SOURCE#$ROOT/} 保持不变）"
echo "  开发：cd versions/$TARGET_NAME && pnpm dev"
echo "  方案：cp iterations/_TEMPLATE.md iterations/IT-00N-<短标题>.md"
