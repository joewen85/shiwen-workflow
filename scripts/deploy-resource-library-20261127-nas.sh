#!/bin/sh
set -eu

cd /volume1/workflow-platform/workflow-platform-codex-ecs-migration
version=20261127-nas
prefix="resource-library-$version"
project=workflow-platform
service=workflow-platform
candidate="workflow-platform:resource-library-$version"
previous="workflow-platform:rollback-pre-resource-library-$version"
storage=/volume1/workflow-library-data
mountpoint=/var/lib/workflow-resource-library
nas_config=docker-compose.resource-library-nas.yml

if docker compose version >/dev/null 2>&1; then
  compose() { docker compose -p "$project" "$@"; }
elif command -v docker-compose >/dev/null 2>&1; then
  compose() { docker-compose -p "$project" "$@"; }
else
  echo '缺少 Docker Compose' >&2
  exit 1
fi

override=$(mktemp)
trap 'rm -f -- "$override"' 0

release_config() {
  printf 'services:\n  workflow-platform:\n    image: %s\n' "$1" > "$override"
}

preflight_mount() {
  if [ ! -e "$storage" ]; then
    install -d -m 0700 "$storage"
  fi
  if [ ! -d "$storage" ] || [ -L "$storage" ] || [ "$(stat -c '%a:%u' "$storage")" != '700:0' ]; then
    echo '群晖资料目录必须是独立的 root 私有目录' >&2
    return 1
  fi
}

verify_disk() {
  docker run --rm --mount "type=bind,src=$storage,dst=$mountpoint" --entrypoint node "$candidate" -e '
    const fs=require("node:fs");
    const path="/var/lib/workflow-resource-library";
    const capacity=fs.statfsSync(path,{bigint:true});
    if(capacity.bsize*capacity.bavail < 1073741824n)throw Error("群晖资料盘可用容量低于 1 GiB");
    const filename=fs.mkdtempSync(path+"/.probe-")+"/verify";
    fs.writeFileSync(filename,"ready",{flag:"wx",mode:0o600,flush:true});
    if(fs.readFileSync(filename,"utf8")!=="ready")throw Error("群晖目录读写失败");
    fs.unlinkSync(filename);
    fs.rmdirSync(require("node:path").dirname(filename));
    console.log("群晖物理目录可写，SQLite "+typeof process.getBuiltinModule("node:sqlite").DatabaseSync);
  '
}

use_previous() {
  echo '恢复旧容器'
  release_config "$previous"
  compose -f docker-compose.yml -f "$override" up -d --no-build --force-recreate "$service"
}

verify_web() {
  port=$(compose -f docker-compose.yml -f "$nas_config" -f "$override" port "$service" 5000)
  port=${port##*:}
  for attempt in $(seq 1 15); do
    status=$(curl --silent --max-time 3 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/api/resource-library" || true)
    if [ "$status" = '401' ] &&
       curl --fail --silent --max-time 3 -o /dev/null "http://127.0.0.1:$port/resources/library/files" &&
       curl --fail --silent --max-time 3 -o /dev/null "http://127.0.0.1:$port/resources/library/tables"; then
      return 0
    fi
    sleep 2
  done
  return 1
}

cutover() {
  preflight_mount
  test ! -e "$storage/current"
  selected=$(docker image inspect --format '{{.Id}}' "$candidate")
  prepared=$(cat "$prefix-ready.txt")
  [ "$selected" = "$prepared" ]
  printf '%s\n' "$selected" > "$prefix-cutover-request.txt.working"
  mv "$prefix-cutover-request.txt.working" "$prefix-cutover-request.txt"
  echo '等待资料库写入暂停'
  for attempt in $(seq 1 40); do
    if [ -f "$prefix-cloud-frozen.txt" ] && [ "$(cat "$prefix-cloud-frozen.txt")" = "$selected" ]; then
      break
    fi
    sleep 3
  done
  if [ ! -f "$prefix-cloud-frozen.txt" ] || [ "$(cat "$prefix-cloud-frozen.txt")" != "$selected" ]; then
    echo '未收到生产迁移许可' >&2
    return 1
  fi

  docker run --rm --env-file .env \
    --env "RESOURCE_LIBRARY_STORAGE_DIR=$mountpoint" \
    --env 'RESOURCE_LIBRARY_IMPORT_PROJECT=juqiivqieiupnzyprmep' \
    --mount "type=bind,src=$storage,dst=$mountpoint" \
    --mount "type=bind,src=$PWD/scripts/migrate-resource-library-to-nas.mjs,dst=/app/scripts/migrate-resource-library-to-nas.mjs,readonly" \
    --entrypoint node "$candidate" scripts/migrate-resource-library-to-nas.mjs

  test -f "$storage/current/library.sqlite"
  test -f "$prefix-cloud-frozen.txt"
  [ "$(cat "$prefix-cloud-frozen.txt")" = "$selected" ]
  printf '%s\n' "$selected" > "$prefix-switch-started.txt"
  release_config "$candidate"
  if ! compose -f docker-compose.yml -f "$nas_config" -f "$override" up -d --no-build --force-recreate "$service" ||
     ! verify_web; then
    use_previous
    echo '新版启动校验失败' >&2
    return 1
  fi

  container=$(compose -f docker-compose.yml -f "$nas_config" -f "$override" ps -q "$service")
  [ "$(docker inspect --format '{{.Image}}' "$container")" = "$selected" ] || { use_previous; return 1; }
  if ! docker exec "$container" node -e '
    const fs=require("node:fs");
    const path=process.env.RESOURCE_LIBRARY_STORAGE_DIR;
    if(path!=="/var/lib/workflow-resource-library"||process.env.RESOURCE_LIBRARY_REQUIRE_ACTIVATION!=="1")process.exit(1);
    const db=new (process.getBuiltinModule("node:sqlite").DatabaseSync)(path+"/current/library.sqlite",{readOnly:true});
    const row=db.prepare("select value from library_settings where name = ?").get("ready");
    const check=db.prepare("pragma quick_check").get();
    if(row?.value!=="1"||check?.quick_check!=="ok")process.exit(1);
    const counts=db.prepare("select kind,count(*) as total from entries group by kind order by kind").all();
    fs.writeFileSync(path+"/current/write-enabled","群晖资料库生产已启用\n",{flag:"wx",mode:0o600,flush:true});
    console.log("生产容器已挂载并校验群晖资料库 "+JSON.stringify(counts));
  '; then
    use_previous
    return 1
  fi

  printf '%s\n' "$selected" > "$prefix-complete.txt.working"
  mv "$prefix-complete.txt.working" "$prefix-complete.txt"
  echo '群晖资料库切换成功'
}

case "${1:-prepare}" in
  prepare)
    preflight_mount
    if [ -e "$storage/current" ]; then
      echo '群晖已有迁移数据，需先核对，不覆盖' >&2
      exit 1
    fi
    container=$(compose ps -q "$service")
    [ -n "$container" ]
    active=$(docker inspect --format '{{.Image}}' "$container")
    if ! docker image inspect "$previous" >/dev/null 2>&1; then
      docker image tag "$active" "$previous"
    fi
    release_config "$candidate"
    compose -f docker-compose.yml -f "$override" build "$service"
    verify_disk
    docker image inspect --format '已构建候选镜像 {{.Id}}' "$candidate"
    docker image inspect --format '可回滚镜像 {{.Id}}' "$previous"
    ;;
  activate)
    # Run as a separate shell so an error cannot skip the failure record.
    if /bin/sh "$0" cutover; then
      exit 0
    else
      printf '%s\n' '切换未完成' > "$prefix-failed.txt"
      exit 1
    fi
    ;;
  cutover)
    cutover
    ;;
  *)
    exit 2
    ;;
esac
