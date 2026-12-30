#!/usr/bin/env bash
# E2E_POSTGRES_IMAGE overrides the source database image (default postgres:15-alpine).
# E2E_MINIO_IMAGE overrides the object store image (default minio/minio).
set -Eeuo pipefail
umask 077

# Re-exec without inherited production settings, including Docker host and AWS profiles.
if [[ ${1:-} != --clean ]]; then
    exec env -i PATH="$PATH" HOME="$HOME" TMPDIR="${TMPDIR:-/tmp}" \
        E2E_POSTGRES_IMAGE="${E2E_POSTGRES_IMAGE:-postgres:15-alpine}" \
        E2E_MINIO_IMAGE="${E2E_MINIO_IMAGE:-minio/minio}" bash "$0" --clean "$@"
fi
[[ $# == 1 ]] || { printf '%s\n' 'unexpected argument' >&2; exit 1; }
unset BACKUP_HEARTBEAT_URL BACKUP_TELEGRAM_BOT_TOKEN BACKUP_TELEGRAM_CHAT_ID RESTORE_BACKUP_KEY
unset DOCKER_HOST DOCKER_CONTEXT
base=$(cd "$(dirname "$0")/.." && pwd)
# shellcheck source=ops/backup/lib.sh
source "$base/lib.sh"
for var in E2E_POSTGRES_IMAGE E2E_MINIO_IMAGE; do
    [[ ${!var:-} =~ ^[a-zA-Z0-9][a-zA-Z0-9._/@:-]*$ ]] || fail "invalid $var"
done
[[ $(docker context inspect --format '{{.Endpoints.docker.Host}}') == unix:///* ]] || fail 'local Docker required'
[[ $TMPDIR == /* && -d $TMPDIR ]] || fail 'invalid TMPDIR'
check_tools age-keygen curl
tmp=$(mktemp -d "$TMPDIR/j3e2e-XXXXXXXX")
export TMPDIR="$tmp"
name=${tmp##*/}

cleanup() {
    local status=$? file id
    trap - EXIT
    set +e
    for file in "$tmp/pg.cid" "$tmp/minio.cid"; do
        [[ -s $file ]] || continue
        id=$(cat "$file")
        if [[ $id =~ ^[0-9a-f]{64}$ ]]; then
            docker rm -fv "$id" >/dev/null || status=1
        else
            log 'invalid container id'
            status=1
        fi
    done
    rm -rf "$tmp" || status=1
    if (( status == 0 )); then log 'PASS e2e (containers, anonymous volumes and temporary files removed)'; fi
    exit "$status"
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP

start_services() {
    local port attempt
    [[ $name =~ ^j3e2e-[A-Za-z0-9]{8}$ && $name != jobber-postgres* ]] || fail 'unsafe container name'
    export BACKUP_PG_CONTAINER="$name"
    docker create --cidfile "$tmp/pg.cid" --network none --name "$name" \
        -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_USER=postgres -e POSTGRES_DB=synthetic "$E2E_POSTGRES_IMAGE" >/dev/null
    pg=$(cat "$tmp/pg.cid")
    [[ $pg =~ ^[0-9a-f]{64}$ ]] || fail 'invalid postgres id'
    docker start "$pg" >/dev/null

    export MINIO_ROOT_USER="$name" MINIO_ROOT_PASSWORD="local-$name-$RANDOM-$RANDOM"
    # Invoke the binary directly and use a writable path for non-root images.
    docker create --cidfile "$tmp/minio.cid" --name "$name-minio" -p 127.0.0.1::9000 \
        -e MINIO_ROOT_USER -e MINIO_ROOT_PASSWORD --entrypoint minio "$E2E_MINIO_IMAGE" server /tmp/data >/dev/null
    minio=$(cat "$tmp/minio.cid")
    [[ $minio =~ ^[0-9a-f]{64}$ ]] || fail 'invalid minio id'
    docker start "$minio" >/dev/null
    port=$(docker port "$minio" 9000/tcp)
    [[ $port =~ ^127\.0\.0\.1:[1-9][0-9]{0,4}$ && $port != *:5434 ]] || fail 'unsafe MinIO binding'
    export BACKUP_S3_ENDPOINT="http://$port" BACKUP_S3_REGION=us-east-1
    export BACKUP_S3_ACCESS_KEY_ID="$MINIO_ROOT_USER" BACKUP_S3_SECRET_ACCESS_KEY="$MINIO_ROOT_PASSWORD"
    export BACKUP_S3_BUCKET="j3e2e-$RANDOM" BACKUP_S3_PREFIX=postgres
    check_storage
    wait_for_pg "$pg"
    for ((attempt=0; attempt<60; attempt++)); do
        if curl -q -fs "$BACKUP_S3_ENDPOINT/minio/health/ready" >/dev/null; then
            s3 create-bucket >/dev/null
            return
        fi
        sleep 1
    done
    fail 'MinIO readiness timeout'
}

seed() {
    docker exec -i "$pg" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d synthetic <<'SQL'
CREATE TABLE schema_migrations (version bigint PRIMARY KEY, dirty boolean NOT NULL);
INSERT INTO schema_migrations VALUES (52, false);
CREATE TABLE users (id int PRIMARY KEY);
CREATE TABLE jobs (id serial PRIMARY KEY, user_id int REFERENCES users(id));
CREATE INDEX jobs_user_id ON jobs(user_id);
CREATE TABLE subscriptions (user_id int REFERENCES users(id));
CREATE TABLE resume_builders (user_id int REFERENCES users(id));
INSERT INTO users VALUES (1), (2);
INSERT INTO jobs (user_id) VALUES (1), (2), (1);
INSERT INTO subscriptions VALUES (1);
INSERT INTO resume_builders VALUES (1), (2);
SQL
    export RESTORE_AGE_IDENTITY_FILE="$tmp/key"
    age-keygen -o "$tmp/key" 2>/dev/null
    BACKUP_AGE_RECIPIENT=$(age-keygen -y "$tmp/key")
    export BACKUP_AGE_RECIPIENT BACKUP_ENABLED=true
}

inventory() {
    s3 list-objects-v2 --prefix "postgres/$1/" --output json | jq -r '.Contents[]?.Key' | LC_ALL=C sort
}

roundtrip() {
    local monthly daily latest writer
    "$base/db-backup.sh"
    monthly=$(inventory monthly)
    daily=$(inventory daily)
    [[ $(wc -l <<<"$daily") -eq 3 && $(wc -l <<<"$monthly") -eq 3 ]] || fail 'unexpected first inventory'
    [[ $monthly == *'/COMPLETE'* && $daily == *'/COMPLETE'* ]] || fail 'missing marker'
    # Commit changes throughout the second snapshot, dump and count queries.
    docker exec -i "$pg" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d synthetic >/dev/null <<'SQL' &
SELECT 'INSERT INTO jobs (user_id) VALUES (1); SELECT pg_sleep(0.02);' FROM generate_series(1, 100)
\gexec
SQL
    writer=$!
    "$base/db-backup.sh"
    wait "$writer"
    [[ $(inventory monthly) == "$monthly" && $(inventory daily | wc -l) -eq 6 ]] || fail 'unexpected second inventory'
    log 'PASS two daily sets, one monthly set (three objects each)'
    "$base/db-restore-test.sh"
    RESTORE_BACKUP_KEY=$(list_markers postgres/monthly)
    export RESTORE_BACKUP_KEY
    [[ $RESTORE_BACKUP_KEY == postgres/monthly/*/COMPLETE ]] || fail 'invalid monthly marker'
    "$base/db-restore-test.sh"
    latest=$(list_markers postgres/daily | LC_ALL=C sort | tail -n 1)
    [[ $latest == postgres/daily/*/COMPLETE ]] || fail 'invalid latest marker'
    RESTORE_BACKUP_KEY=$latest
    log 'PASS latest and explicit monthly restores'
}

expect_failure() {
    local reason=$1
    shift
    if "$@" >"$tmp/result" 2>&1; then fail "unexpected success ($reason)"; fi
    grep -Fq "$reason" "$tmp/result" || { cat "$tmp/result" >&2; fail "expected $reason"; }
    log "PASS rejected $reason"
}

negative_cases() {
    local object
    object="${RESTORE_BACKUP_KEY%/COMPLETE}/db.dump.age"
    download "$object" "$tmp/original"
    printf 'corrupt' >"$tmp/bad"
    s3 put-object --key "$object" --body "$tmp/bad" >/dev/null
    expect_failure 'ciphertext checksum mismatch' "$base/db-restore-test.sh"
    s3 put-object --key "$object" --body "$tmp/original" >/dev/null
    age-keygen -o "$tmp/wrong" 2>/dev/null
    expect_failure 'step=decrypt' env RESTORE_AGE_IDENTITY_FILE="$tmp/wrong" "$base/db-restore-test.sh"
    env -i PATH="$PATH" BACKUP_ENABLED=false "$base/db-backup.sh" | grep -q disabled
    log 'PASS disabled without configuration'
    expect_failure 'missing BACKUP_S3_BUCKET' env -u BACKUP_S3_BUCKET "$base/db-backup.sh"
    grep -q 'Telegram alert skipped' "$tmp/result" || fail 'missing alert attempt'
    docker exec "$pg" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d synthetic \
        -c 'UPDATE schema_migrations SET dirty = true'
    expect_failure 'step=manifest' "$base/db-backup.sh"
    [[ $(inventory daily | wc -l) -eq 6 ]] || fail 'dirty migration published objects'
}

start_services
seed
roundtrip
negative_cases
