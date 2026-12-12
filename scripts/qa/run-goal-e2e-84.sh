#!/usr/bin/env bash
set -euo pipefail

# Ejecutar desde la raíz del repo de pruebas .84. No muestra ni persiste secretos.
image="${BK_E2E_IMAGE:-bk-web-e2e-goal:84}"
app_url="${BK_E2E_APP_URL:-http://127.0.0.1:5173}"
artifacts="${BK_E2E_ARTIFACT_DIR:-/tmp/bk-goal-e2e-evidence}"
mkdir -p "$artifacts"

api_id="$(docker compose --env-file .env ps -q api)"
pg_id="$(docker compose --env-file .env ps -q postgres)"
if [[ -z "$api_id" || -z "$pg_id" ]]; then
  echo "No encuentro los contenedores API/PostgreSQL del compose de .84." >&2
  exit 1
fi

pg_ip="$(docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$pg_id")"
if [[ -z "$pg_ip" ]]; then
  echo "No pude resolver la IP interna de PostgreSQL." >&2
  exit 1
fi

db_url="$(docker exec "$api_id" sh -lc 'printf %s "$DATABASE_URL"')"
db_url="${db_url/postgres:5432/$pg_ip:5432}"
if [[ "$db_url" == *"postgres:5432"* || -z "$db_url" ]]; then
  echo "DATABASE_URL no apunta al servicio PostgreSQL esperado." >&2
  unset db_url
  exit 1
fi

if [[ -n "${BK_E2E_TESTS:-}" ]]; then
  read -r -a tests <<< "$BK_E2E_TESTS"
else
  tests=(
    scene-read-aloud-import-to-director.e2e.mjs
    story-guide-import-links.e2e.mjs
    temporary-resources.e2e.mjs
      narrator-npc-dice-real.e2e.mjs
    player-dice-3d-privacy.e2e.mjs
  )
fi

for test_file in "${tests[@]}"; do
  source="$PWD/apps/web/e2e/$test_file"
  if [[ ! -f "$source" ]]; then
    echo "Falta el test $source" >&2
    unset db_url
    exit 1
  fi
  docker run --rm --network host \
    -e DATABASE_URL="$db_url" \
    -e BK_E2E_APP_URL="$app_url" \
    -e BK_E2E_ARTIFACT_DIR=/out \
    -e BK_E2E_VIEWPORT=390x844 \
    -e BK_E2E_PRESERVE_QA="${BK_E2E_PRESERVE_QA:-0}" \
    -v "$artifacts:/out" \
    -v "$source:/app/apps/web/e2e/$test_file:ro" \
    "$image" node --test "e2e/$test_file"
done

unset db_url
echo "E2E finalizados. Revisa los JSON/capturas en: $artifacts"
