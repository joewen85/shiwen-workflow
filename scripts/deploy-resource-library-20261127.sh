#!/bin/sh
set -eu

cd /volume1/workflow-platform/workflow-platform-codex-ecs-migration
project=workflow-platform
service=workflow-platform
candidate=workflow-platform:resource-library-20261127
previous=workflow-platform:rollback-pre-resource-library-20261127

if docker compose version >/dev/null 2>&1; then
  compose() { docker compose -p "$project" "$@"; }
else
  compose() { docker-compose -p "$project" "$@"; }
fi

override=$(mktemp)
trap 'rm -f -- "$override"' 0
release_config() {
  printf 'services:\n  workflow-platform:\n    image: %s\n' "$1" > "$override"
}
running_image() {
  container=$(compose ps -q "$service")
  test -n "$container"
  docker inspect --format '{{.Image}}' "$container"
}
use_image() {
  release_config "$1"
  compose -f docker-compose.yml -f "$override" up -d --no-build --force-recreate "$service"
}
probe_release() {
  port=$(compose port "$service" 5000)
  port=${port##*:}
  for attempt in $(seq 1 18); do
    status=$(curl --silent --max-time 3 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/api/resource-library" || true)
    if [ "$status" = '401' ] && curl --fail --silent --max-time 3 -o /dev/null "http://127.0.0.1:$port/login"; then
      return 0
    fi
    sleep 3
  done
  return 1
}

case "${1:-status}" in
  prepare)
    active=$(running_image)
    if ! docker image inspect "$previous" >/dev/null 2>&1; then
      docker image tag "$active" "$previous"
    fi
    release_config "$candidate"
    compose -f docker-compose.yml -f "$override" build "$service"
    docker image inspect --format '已构建候选镜像 {{.Id}}' "$candidate"
    docker image inspect --format '可回滚镜像 {{.Id}}' "$previous"
    ;;
  activate)
    docker image inspect "$candidate" "$previous" >/dev/null
    if ! use_image "$candidate" || ! probe_release; then
      echo '发布检查失败，开始恢复旧镜像' >&2
      use_image "$previous"
      compose ps "$service"
      exit 1
    fi
    running_image
    compose ps "$service"
    ;;
  rollback)
    docker image inspect "$previous" >/dev/null
    use_image "$previous"
    compose ps "$service"
    ;;
  status)
    compose ps "$service"
    ;;
  *)
    echo 'Usage: deploy-resource-library.sh prepare|activate|rollback|status' >&2
    exit 2
    ;;
esac
