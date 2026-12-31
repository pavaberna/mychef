#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")/.."

target="backups/$(date +%Y-%m-%d_%H-%M-%S)"
mkdir -p "$target"

docker compose exec -T db pg_dump -U mychef -Fc --no-owner --no-privileges mychef > "$target/mychef.dump"
docker compose exec -T web tar -cf - uploads > "$target/uploads.tar"

docker compose exec -T db pg_restore --list < "$target/mychef.dump" > /dev/null
tar -tf "$target/uploads.tar" > /dev/null

echo "Kész: $target"
