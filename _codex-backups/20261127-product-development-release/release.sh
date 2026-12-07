#!/bin/sh
set -eu

project_root=/volume1/workflow-platform/workflow-platform-codex-ecs-migration
release_dir="$project_root/_codex-backups/20261127-product-development-release"
project=workflow-platform
service=workflow-platform
previous=workflow-platform:rollback-pre-product-development-20261127
candidate=workflow-platform:product-development-20261127
probe_name=workflow-platform-product-development-probe-20261127

cd "$project_root"
if ! mkdir "$release_dir/release.lock" 2>/dev/null; then
  echo '已有发布进程，请查阅发布日志' >&2
  exit 1
fi

override=''
probe=''
cleanup() {
  if [ -n "$probe" ]; then docker rm -f "$probe" >/dev/null 2>&1 || true; fi
  if [ -n "$override" ]; then rm -f -- "$override"; fi
  rmdir "$release_dir/release.lock" || true
}
trap cleanup 0
trap 'exit 1' HUP INT TERM

if docker compose version >/dev/null 2>&1; then
  compose() { docker compose -p "$project" "$@"; }
else
  compose() { docker-compose -p "$project" "$@"; }
fi

container=$(compose ps -q "$service")
test -n "$container"
active=$(docker inspect --format '{{.Image}}' "$container")
mounts=$(docker inspect --format '{{range .Mounts}}{{println .Destination}}{{end}}' "$container")
storage_mode=''
if [ "$mounts" = '/var/lib/workflow-resource-library' ]; then
  source=$(docker inspect --format '{{range .Mounts}}{{.Source}}{{end}}' "$container")
  test "$source" = '/volume1/workflow-library-data'
  test -f "$source/current/write-enabled"
  storage_mode='nas'
elif [ -n "$mounts" ]; then
  echo '生产挂载与发布配置不一致，停止切换' >&2
  exit 1
fi

override=$(mktemp)
compose_release() {
  if [ "$storage_mode" = 'nas' ]; then
    compose -f docker-compose.yml -f docker-compose.resource-library-nas.yml -f "$override" "$@"
  else
    compose -f docker-compose.yml -f "$override" "$@"
  fi
}
use_image() {
  printf 'services:\n  workflow-platform:\n    image: %s\n' "$1" > "$override"
  compose_release up -d --no-deps --no-build --force-recreate "$service"
}

http_status() {
  curl --silent --max-time 4 --output /dev/null --write-out '%{http_code}' "http://$1$2" || true
}
verify_routes() {
  endpoint=$1
  for attempt in $(seq 1 25); do
    if [ "$(http_status "$endpoint" '/login')" = '200' ] &&
       [ "$(http_status "$endpoint" '/product-development/ideas')" = '200' ] &&
       [ "$(http_status "$endpoint" '/product-development/schedule')" = '200' ] &&
       [ "$(http_status "$endpoint" '/workflow')" = '200' ] &&
       [ "$(http_status "$endpoint" '/resources/library/files')" = '200' ] &&
       [ "$(http_status "$endpoint" '/api/workflows?workspace=research-ideas')" = '401' ] &&
       [ "$(http_status "$endpoint" '/api/activity-workbench?workspace=research')" = '401' ] &&
       [ "$(http_status "$endpoint" '/api/resource-library')" = '401' ] &&
       curl --fail --silent --max-time 4 "http://$endpoint/activity-workbench/index.html?workspace=research" | grep -Fq "const researchSchedule=workspaceMode==='research'"; then
      return 0
    fi
    sleep 2
  done
  return 1
}

if [ -f "$release_dir/complete.txt" ]; then
  test "$active" = "$(cat "$release_dir/complete.txt")"
  echo '研发系统版本已上线'
  exit 0
fi

if command -v sha256sum >/dev/null 2>&1; then
  (cd "$release_dir/payload" && sha256sum -c ../payload.sha256)
fi

if ! docker image inspect "$previous" >/dev/null 2>&1; then
  docker image tag "$active" "$previous"
fi
test "$active" = "$(docker image inspect --format '{{.Id}}' "$previous")"
printf '保留当前生产镜像 %s，资料库模式 %s\n' "$active" "${storage_mode:-cloud}"

docker build --file "$release_dir/Dockerfile" --tag "$candidate" "$release_dir/payload"
new_image=$(docker image inspect --format '{{.Id}}' "$candidate")
test "$new_image" != "$active"
printf '候选镜像 %s\n' "$new_image"

probe=$(docker run -d --rm --name "$probe_name" --env-file .env -p 127.0.0.1::5000 "$candidate")
probe_endpoint=$(docker port "$probe" 5000/tcp)
if ! verify_routes "$probe_endpoint"; then
  echo '候选容器校验失败，生产容器未切换' >&2
  docker logs --tail 40 "$probe" >&2
  exit 1
fi
docker rm -f "$probe" >/dev/null
probe=''
echo '候选容器校验通过，切换生产服务'

live_container=$(compose ps -q "$service")
test "$active" = "$(docker inspect --format '{{.Image}}' "$live_container")"
live_endpoint=$(docker port "$live_container" 5000/tcp | head -n 1)
live_endpoint="127.0.0.1:${live_endpoint##*:}"

if use_image "$candidate" && verify_routes "$live_endpoint" &&
    [ "$(docker inspect --format '{{.Image}}' "$(compose_release ps -q "$service")")" = "$new_image" ]; then
  printf '%s\n' "$new_image" > "$release_dir/complete.txt.working"
  mv -f "$release_dir/complete.txt.working" "$release_dir/complete.txt"
  compose_release ps "$service"
  echo '研发系统已上线，生产路由校验通过'
else
  echo '生产校验未通过，正在恢复旧镜像' >&2
  previous_healthy=''
  if use_image "$previous"; then
    for attempt in $(seq 1 18); do
      if [ "$(http_status "$live_endpoint" '/login')" = '200' ]; then
        previous_healthy=1
        break
      fi
      sleep 2
    done
  fi
  if [ "$previous_healthy" = '1' ]; then
    echo '旧镜像已恢复' >&2
  else
    echo '请在群晖检查回滚后的容器状态' >&2
  fi
  exit 1
fi
