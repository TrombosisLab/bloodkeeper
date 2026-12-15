#!/usr/bin/env bash
set -euo pipefail
umask 077

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

api_only=0

if [ "$#" -eq 2 ] && [ "$1" = "--api-only" ]; then
    api_only=1
    shift
elif [ "$#" -ne 3 ]; then
    echo "Uso: $0 IMAGEN_API IMAGEN_WEB IMAGEN_PLAYWRIGHT"
    echo "Uso: $0 --api-only IMAGEN_API"
    exit 2
fi

api_image="$1"
web_image="${2:-}"
runner_image="${3:-}"

net=""
pg=""
api=""
web=""
runner=""
tmp=""

cleanup() {
    rc=$?
    trap - EXIT
    set +e

    if [ "$rc" -ne 0 ]; then
        echo "=== DIAGNOSTICO ==="
        [ -z "$api" ] || docker logs --tail 40 "$api"
        [ -z "$web" ] || docker logs --tail 40 "$web"
    fi

    if [ -n "$tmp" ] && [ -f "$tmp/artifacts/timeline-e2e-result.json" ]; then
        cat "$tmp/artifacts/timeline-e2e-result.json"
    fi

    failed=0

    for id in "$runner" "$web" "$api" "$pg"; do
        if [ -n "$id" ]; then
            docker rm -fv "$id" >/dev/null || failed=1
        fi
    done

    if [ -n "$net" ]; then
        docker network rm "$net" >/dev/null || failed=1
    fi

    if [ -n "$tmp" ]; then
        rm -rf -- "$tmp" || failed=1
    fi

    if [ "$failed" -eq 0 ]; then
        echo "TEMP_CLEANUP=PASS"
    else
        echo "TEMP_CLEANUP=FAIL"
        rc=1
    fi

    exit "$rc"
}

trap cleanup EXIT

echo "=== COMPROBACIONES PREVIAS ==="

images=("$api_image" postgres:17-alpine)

if [ "$api_only" -eq 0 ]; then
    images+=("$web_image" "$runner_image")
fi

for image in "${images[@]}"; do
    docker image inspect "$image" >/dev/null
done

tmp=$(mktemp -d /tmp/bkqa-chronicle.XXXXXXXX)
mkdir -p "$tmp/artifacts"

token=$(cat /proc/sys/kernel/random/uuid)
wrong_token=$(cat /proc/sys/kernel/random/uuid)
password=$(cat /proc/sys/kernel/random/uuid)

test "$token" != "$wrong_token"

db_url="postgresql://qa_test:${password}@bkqa-pg-synthetic:5432/bloodkeeper_test"

echo "=== RED INTERNA AISLADA ==="

net=$(docker network create --internal "bkqa-chronicle-${token}")
test "$(docker network inspect "$net" --format '{{.Internal}}')" = "true"

echo "=== POSTGRESQL SINTETICO ==="

pg=$(docker create \
  --pull never \
  --network "$net" \
  --network-alias bkqa-pg-synthetic \
  --tmpfs /var/lib/postgresql/data:rw,size=1g \
  -e POSTGRES_USER=qa_test \
  -e POSTGRES_PASSWORD="$password" \
  -e POSTGRES_DB=bloodkeeper_test \
  postgres:17-alpine \
  postgres -c "bkqa.run_token=$token")

docker start "$pg" >/dev/null

ready=0
for i in $(seq 1 60); do
    if docker exec "$pg" pg_isready \
        -h 127.0.0.1 \
        -U qa_test \
        -d bloodkeeper_test >/dev/null 2>&1; then
        ready=1
        break
    fi
    sleep 1
done
test "$ready" -eq 1

db_query() {
    docker exec -e PGPASSWORD="$password" "$pg" \
        psql -h 127.0.0.1 -U qa_test -d bloodkeeper_test \
        -v ON_ERROR_STOP=1 -Atc "$1"
}

test "$(db_query "SELECT current_setting('bkqa.run_token', true)")" = "$token"

echo "POSTGRESQL_TOKEN=PASS"

echo "=== API TEMPORAL ==="

api=$(docker create \
  --pull never \
  --network "$net" \
  --network-alias api \
  --user 0:0 \
  -e PORT=3000 \
  -e DATABASE_URL="$db_url" \
  -e BK_QA_RUN_TOKEN="$token" \
  --mount "type=bind,source=$repo/apps/api,target=/qa-api,readonly" \
  --workdir /app/apps/api \
  --entrypoint sh \
  "$api_image" \
  -ec '
    cmp /qa-api/package.json package.json
    cmp /qa-api/package-lock.json package-lock.json

    rm -rf src tests prisma
    cp -a /qa-api/src .
    cp -a /qa-api/tests .
    cp -a /qa-api/prisma .

    npm run typecheck
    npm run build
    npm exec --offline -- prisma migrate deploy

    exec node dist/main.js
  ')

docker start "$api" >/dev/null

ready=0
for i in $(seq 1 120); do
    if docker exec "$api" node -e \
        "fetch('http://127.0.0.1:3000/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))" \
        >/dev/null 2>&1; then
        ready=1
        break
    fi
    sleep 1
done
test "$ready" -eq 1

api_ip=$(docker inspect \
    --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$api")

test -n "$api_ip"

connections=$(db_query "
SELECT count(*)
FROM pg_stat_activity
WHERE datname=current_database()
AND usename=current_user
AND client_addr='${api_ip}'::inet
")

test "$connections" -gt 0

echo "API_DATABASE_CONNECTION=PASS"

echo "=== PRUEBA NEGATIVA API ==="

if docker exec \
    -e BK_QA_RUN_TOKEN="$wrong_token" \
    "$api" node --test \
    tests/chronicle-ai-regressions-http.integration.mjs \
    > "$tmp/api-negative.log" 2>&1; then

    echo "ERROR: la API acepto un token incorrecto"
    exit 1
fi

grep -Fq 'PostgreSQL no pertenece a esta ejecucion sintetica QA' \
    "$tmp/api-negative.log"

echo "API_INVALID_TOKEN_REJECTED=PASS"

echo "=== INTEGRACION HTTP ==="

docker exec "$api" node --test \
    tests/chronicle-ai-regressions-http.integration.mjs


echo "API_INTEGRATION=PASS"

verify_clean_database() {
    echo "=== COMPROBAR AUSENCIA DE DATOS RESIDUALES ==="

    for table in users chronicles library_resources chronicle_ai_proposal_imports; do
        count=$(db_query "SELECT count(*) FROM \"$table\"")
        test "$count" = "0"
        echo "$table: $count"
    done

    echo "SYNTHETIC_DATABASE_CLEAN=PASS"
}

if [ "$api_only" -eq 1 ]; then
    verify_clean_database
    echo "API_SYNTHETIC_VALIDATION=PASS"
    exit 0
fi


echo "=== WEB TEMPORAL ==="

web=$(docker create \
  --pull never \
  --network "$net" \
  --network-alias web \
  --network-alias bkqa-web-synthetic \
  --user 0:0 \
  --mount "type=bind,source=$repo/apps/web,target=/qa-web,readonly" \
  --workdir /app/apps/web \
  --entrypoint sh \
  "$web_image" \
  -ec '
    cmp /qa-web/package.json package.json
    cmp /qa-web/package-lock.json package-lock.json

    rm -rf src
    cp -a /qa-web/src .

    if [ -d /qa-web/public ]; then
        rm -rf public
        cp -a /qa-web/public .
    fi

    npm run typecheck
    npm run build

    exec npm run dev -- --host 0.0.0.0
  ')

docker start "$web" >/dev/null

ready=0
for i in $(seq 1 120); do
    if docker exec "$web" node -e \
        "fetch('http://127.0.0.1:5173/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))" \
        >/dev/null 2>&1; then
        ready=1
        break
    fi
    sleep 1
done
test "$ready" -eq 1

resolved_api=$(docker exec "$web" node -e \
    "require('node:dns').lookup('api',(e,a)=>{if(e)process.exit(1);console.log(a)})")

test "$resolved_api" = "$api_ip"

echo "WEB_API_CONNECTION=PASS"

echo "=== PREPARAR PLAYWRIGHT ==="

docker cp "$web:/app/apps/web/node_modules" "$tmp/"

web_ip=$(docker inspect \
    --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$web")

test -n "$web_ip"

runner=$(docker create \
  --pull never \
  --network "$net" \
  --shm-size=256m \
  --user 0:0 \
  -e DATABASE_URL="$db_url" \
  -e BK_QA_RUN_TOKEN="$token" \
  -e BK_QA_WRONG_TOKEN="$wrong_token" \
  -e BK_E2E_APP_URL="http://${web_ip}:5173" \
  -e BK_E2E_ARTIFACT_DIR=/artifacts \
  --mount "type=bind,source=$tmp/node_modules,target=/app/apps/web/node_modules,readonly" \
  --mount "type=bind,source=$repo/apps/web/e2e,target=/app/apps/web/e2e,readonly" \
  --mount "type=bind,source=$tmp/artifacts,target=/artifacts" \
  --workdir /app/apps/web \
  --entrypoint sh \
  "$runner_image" \
  -ec '
    export BK_E2E_CHROMIUM_PATH=$(node --input-type=module -e "
        import { chromium } from \"playwright\";
        console.log(chromium.executablePath())
    ")

    test -x "$BK_E2E_CHROMIUM_PATH"

    echo "=== PRUEBA NEGATIVA E2E ==="

    if BK_QA_RUN_TOKEN="$BK_QA_WRONG_TOKEN" \
        node --test e2e/chronicle-timeline-ai.e2e.mjs \
        > /tmp/e2e-negative.log 2>&1; then

        echo "ERROR: la E2E acepto un token incorrecto"
        exit 1
    fi

    grep -Fq "PostgreSQL no pertenece a esta ejecucion sintetica QA" \
        /tmp/e2e-negative.log

    echo "E2E_INVALID_TOKEN_REJECTED=PASS"

    echo "=== PRUEBA FUNCIONAL E2E ==="

    node --test e2e/chronicle-timeline-ai.e2e.mjs
  ')

docker start -a "$runner"

test "$(docker inspect --format '{{.State.ExitCode}}' "$runner")" = "0"

test -f "$tmp/artifacts/timeline-e2e-result.json"

verify_clean_database
echo "BK-QA-08 VALIDACION=PASS"
