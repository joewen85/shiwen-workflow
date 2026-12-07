#!/bin/sh
set -eu

printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" 'DSM 已启动资料库发布入口' >> /volume1/workflow-platform/workflow-platform-codex-ecs-migration/resource-library-release-run.log
cd /volume1/workflow-platform/workflow-platform-codex-ecs-migration
version=20261127-nas
script="scripts/deploy-resource-library-$version.sh"
prefix="resource-library-$version"

if [ -f "$prefix-complete.txt" ]; then
  echo '该版本已发布'
elif [ -f "$prefix-ready.txt" ]; then
  /bin/sh "$script" activate > "$prefix-activate.log" 2>&1
  mv "$prefix-ready.txt" "$prefix-verified.txt"
  echo '新版容器已切换'
elif [ -f "$prefix-prepare.log" ] &&
     grep -q '^已构建候选镜像 sha256:' "$prefix-prepare.log" &&
     grep -q '^可回滚镜像 sha256:' "$prefix-prepare.log"; then
  echo '新版镜像已构建，待数据库检查完成后运行此任务'
else
  /bin/sh "$script" prepare > "$prefix-prepare.log" 2>&1
  echo '新版镜像已构建，待数据库检查完成后运行此任务'
fi
