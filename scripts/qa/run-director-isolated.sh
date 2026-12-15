#!/usr/bin/env bash
set -euo pipefail
umask 077

if [ "$#" -ne 1 ]; then
    echo "Uso: $0 IMAGEN_API"
    exit 2
fi

image="$1"
net=""
pg=""

cleanup() {
    rc=$?
    trap - EXIT
    set +e

    failed=0

    if [ -n "$pg" ]; then
        docker rm -fv "$pg" >/dev/null || failed=1
    fi

    if [ -n "$net" ]; then
        docker network rm "$net" >/dev/null || failed=1
    fi

    if [ "$failed" -eq 0 ]; then
        echo "DIRECTOR_TEMP_CLEANUP=PASS"
    else
        echo "DIRECTOR_TEMP_CLEANUP=FAIL"
        rc=1
    fi

    exit "$rc"
}

trap cleanup EXIT

docker image inspect "$image" postgres:17-alpine >/dev/null

token=$(cat /proc/sys/kernel/random/uuid)

net=$(docker network create --internal "bkqa-director-$token")

test "$(docker network inspect "$net" \
    --format '{{.Internal}}')" = "true"

pg=$(docker create \
    --pull never \
    --network "$net" \
    --network-alias director-db \
    --tmpfs /var/lib/postgresql/data:rw,size=1g \
    -e POSTGRES_USER=postgres \
    -e POSTGRES_PASSWORD=local_only \
    -e POSTGRES_DB=director_qa \
    postgres:17-alpine)

docker start "$pg" >/dev/null

ready=0

for i in $(seq 1 60); do
    if docker exec "$pg" pg_isready \
        -h 127.0.0.1 \
        -U postgres \
        -d director_qa >/dev/null 2>&1
    then
        ready=1
        break
    fi

    sleep 1
done

test "$ready" -eq 1

docker run --rm \
    --pull never \
    --network "$net" \
    -e DIRECTOR_ISOLATED_QA=1 \
    -e DATABASE_URL=postgresql://postgres:local_only@director-db:5432/director_qa \
    --entrypoint sh \
    "$image" -ec '
        npm run build --silent
        npm exec --offline -- prisma migrate deploy
        node --test tests/director-isolated-postgres.integration.mjs
    '

echo "DIRECTOR_ISOLATED_VALIDATION=PASS"
