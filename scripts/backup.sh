#!/bin/sh
# Mentés az adatbázisról és a feltöltött képekről a backups/ mappába.
# Futtatás a projekt mappájából, futó konténerek mellett: sh scripts/backup.sh
set -eu
umask 077
cd "$(dirname "$0")/.."

target="backups/$(date +%Y-%m-%d_%H-%M-%S)"
mkdir -p "$target"

docker compose exec -T db pg_dump -U mychef -Fc --no-owner --no-privileges mychef > "$target/mychef.dump"
docker compose exec -T web tar -cf - uploads > "$target/uploads.tar"

# Ellenőrzés: mindkét fájl olvasható-e, nem csak létezik.
docker compose exec -T db pg_restore --list < "$target/mychef.dump" > /dev/null
tar -tf "$target/uploads.tar" > /dev/null

echo "Kész: $target"
