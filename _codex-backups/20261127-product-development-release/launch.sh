#!/bin/sh
set -eu
release_dir=/volume1/workflow-platform/workflow-platform-codex-ecs-migration/_codex-backups/20261127-product-development-release
exec /bin/sh "$release_dir/release.sh" >> "$release_dir/release.log" 2>&1
