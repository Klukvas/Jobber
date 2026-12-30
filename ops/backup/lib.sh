#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

log() { printf '%s\n' "$*" >&2; }
fail() { log "$1"; exit 1; }

require() {
    local name
    for name in "$@"; do
        [[ -n ${!name:-} ]] || fail "missing $name"
        [[ ${!name} != *[[:cntrl:]]* ]] || fail "invalid $name"
    done
}

check_tools() {
    local tool
    for tool in aws age docker jq "$@"; do
        command -v "$tool" >/dev/null || fail "missing $tool"
    done
    command -v sha256sum >/dev/null || command -v shasum >/dev/null || fail 'missing SHA-256 tool'
}

digest() {
    local result
    if command -v sha256sum >/dev/null; then
        result=$(sha256sum < "$1")
    else
        result=$(shasum -a 256 < "$1")
    fi
    [[ ${result%% *} =~ ^[0-9a-f]{64}$ ]] || fail 'invalid SHA-256 result'
    printf '%s\n' "${result%% *}"
}

check_storage() {
    require BACKUP_S3_ENDPOINT BACKUP_S3_REGION BACKUP_S3_BUCKET BACKUP_S3_PREFIX \
        BACKUP_S3_ACCESS_KEY_ID BACKUP_S3_SECRET_ACCESS_KEY
    check_origin "$BACKUP_S3_ENDPOINT" || fail 'invalid BACKUP_S3_ENDPOINT'
    [[ $BACKUP_S3_REGION =~ ^[a-z0-9][a-z0-9-]{0,62}$ ]] || fail 'invalid BACKUP_S3_REGION'
    [[ $BACKUP_S3_BUCKET =~ ^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$ ]] || fail 'invalid BACKUP_S3_BUCKET'
    [[ $BACKUP_S3_PREFIX =~ ^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*$ && ${#BACKUP_S3_PREFIX} -le 512 ]] ||
        fail 'invalid BACKUP_S3_PREFIX'

    # Do not fall back to a local profile, instance role or session token.
    unset AWS_PROFILE AWS_DEFAULT_PROFILE AWS_SESSION_TOKEN AWS_SECURITY_TOKEN
    export AWS_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_ACCESS_KEY"
    export AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_EC2_METADATA_DISABLED=true
    export AWS_PAGER='' AWS_RETRY_MODE=standard AWS_MAX_ATTEMPTS=3
    export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
}

check_telegram() {
    [[ -z ${BACKUP_TELEGRAM_BOT_TOKEN:-} || $BACKUP_TELEGRAM_BOT_TOKEN =~ ^[0-9]+:[A-Za-z0-9_-]+$ ]] ||
        fail 'invalid BACKUP_TELEGRAM_BOT_TOKEN'
    [[ -z ${BACKUP_TELEGRAM_CHAT_ID:-} || $BACKUP_TELEGRAM_CHAT_ID =~ ^-?[0-9]+$ ]] ||
        fail 'invalid BACKUP_TELEGRAM_CHAT_ID'
}

s3() {
    aws --endpoint-url "$BACKUP_S3_ENDPOINT" --region "$BACKUP_S3_REGION" \
        --cli-connect-timeout 10 --cli-read-timeout 120 s3api "$@" --bucket "$BACKUP_S3_BUCKET" 2>/dev/null
}

list_markers() {
    s3 list-objects-v2 --prefix "$1/" --output json |
        jq -r '.Contents[]?.Key | select(endswith("/COMPLETE"))'
}

download() {
    s3 get-object --key "$1" "$2" >/dev/null
    [[ -s $2 ]] || fail 'empty object'
}

# The only SQL shared by the source snapshot and the isolated recovery database.
# Keep bigint values exact even when jq represents JSON numbers as doubles.
state_sql() {
    cat <<'SQL'
SELECT json_build_object(
  'pg_major', current_setting('server_version_num')::int / 10000,
  'migration', (SELECT json_build_object('version', version::text, 'dirty', dirty)
                FROM public.schema_migrations),
  'tables', (SELECT json_agg(format('%I.%I', schemaname, tablename)
                             ORDER BY schemaname COLLATE "C", tablename COLLATE "C")
             FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
             AND schemaname !~ '^pg_(toast|temp)'),
  'counts', json_build_object(
    'users', (SELECT count(*)::text FROM public.users),
    'subscriptions', (SELECT count(*)::text FROM public.subscriptions),
    'jobs', (SELECT count(*)::text FROM public.jobs),
    'resume_builders', (SELECT count(*)::text FROM public.resume_builders))
);
SQL
}

check_state() {
    jq -se 'length == 1 and (.[0] | .pg_major == 15 and .migration.dirty == false and
           (.migration.version | test("^[0-9]+$")) and (.tables | length > 0))' "$1" >/dev/null 2>&1 ||
        fail 'expected PG15 with a clean migration and nonempty schema'
}

wait_for_pg() {
    local attempt
    for ((attempt=0; attempt<60; attempt++)); do
        docker exec "$1" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 && return 0
        sleep 1
    done
    fail 'postgres readiness timeout'
}

check_origin() {
    local origin='^(https://[A-Za-z0-9][A-Za-z0-9.-]*|http://127\.0\.0\.1)(:([1-9][0-9]{0,4}))?$'
    [[ $1 =~ $origin ]] || return 1
    local port=${BASH_REMATCH[3]:-443}
    (( port <= 65535 && port != 5434 )) && [[ $1 != *..* ]]
}

check_url() {
    local url=$1 host=${1#https://}
    [[ $url == https://*/* && $url != *[[:space:][:cntrl:]]* &&
       $url != *'"'* && $url != *\\* ]] && check_origin "https://${host%%/*}"
}

# Keep URLs containing tokens out of process arguments and diagnostics.
ping_url() {
    local url=$1
    shift
    check_url "$url" || return 1
    printf 'url = "%s"\n' "$url" |
        curl -q --config - --globoff --fail --silent --max-time 15 --output /dev/null "$@" 2>/dev/null
}
