#!/bin/sh
set -eu

PROJECT_DIR="/volume1/workflow-platform/workflow-platform-codex-ecs-migration"
PROJECT_NAME="workflow-platform"
SERVICE="workflow-platform"

cd "$PROJECT_DIR"

if docker compose version >/dev/null 2>&1; then
  compose_raw() { docker compose -p "$PROJECT_NAME" "$@"; }
elif command -v docker-compose >/dev/null 2>&1; then
  compose_raw() { docker-compose -p "$PROJECT_NAME" "$@"; }
else
  echo "错误：未找到 Docker Compose 命令" >&2
  exit 1
fi

compose() {
  if [ -f /volume1/workflow-library-data/current/write-enabled ]; then
    compose_raw -f docker-compose.yml -f docker-compose.resource-library-nas.yml "$@"
  else
    compose_raw "$@"
  fi
}

echo "[1/3] 增量构建新镜像（复用依赖缓存，旧容器继续运行）"
compose build "$SERVICE"

echo "[2/3] 构建成功，重新创建并启动容器"
compose up -d --force-recreate "$SERVICE"

echo "[3/3] 当前状态"
compose ps
echo "部署完成"
