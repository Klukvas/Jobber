#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
if [[ ${BACKUP_ENABLED:-} != true ]]; then
    printf '%s\n' 'database backup disabled'
    exit 0
fi

base=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=ops/backup/lib.sh
source "$base/lib.sh"
work='' lock='' exporter='' step=config
managed=false
if [[ ${1:-} == --systemd ]]; then managed=true; fi

cleanup() {
    local status=$?
    trap - EXIT
    set +e
    if [[ -n $exporter ]]; then
        exec 3>&-
        kill "$exporter" 2>/dev/null
        wait "$exporter" 2>/dev/null
    fi
    if [[ -n $work ]]; then rm -rf "$work" || status=1; fi
    if [[ -n $lock ]]; then rmdir "$lock" || status=1; fi
    if (( status != 0 )); then
        log "backup failed step=$step"
        if ! $managed; then "$base/notify-failure.sh" backup "$step"; fi
    fi
    exit "$status"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

stage() {
    step=$1
    if $managed; then printf '%s\n' "$step" > /run/cursopus-backup/step; fi
}

validate() {
    stage config
    [[ $# == 0 || ( $# == 1 && $1 == --systemd ) ]] || fail 'unexpected argument'
    require BACKUP_PG_CONTAINER BACKUP_AGE_RECIPIENT
    [[ $BACKUP_PG_CONTAINER =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]+$ ]] || fail 'invalid BACKUP_PG_CONTAINER'
    [[ $BACKUP_AGE_RECIPIENT =~ ^age1[a-z0-9]+$ ]] || fail 'invalid BACKUP_AGE_RECIPIENT'
    check_storage
    check_telegram
    check_tools mkfifo
    age -r "$BACKUP_AGE_RECIPIENT" </dev/null >/dev/null 2>&1 || fail 'invalid BACKUP_AGE_RECIPIENT'
    if [[ -n ${BACKUP_HEARTBEAT_URL:-} ]]; then
        check_url "$BACKUP_HEARTBEAT_URL" || fail 'invalid BACKUP_HEARTBEAT_URL'
        command -v curl >/dev/null || fail 'missing curl'
    fi
    local root=${TMPDIR:-/tmp}
    [[ $root == /* && -d $root && -w $root ]] || fail 'invalid TMPDIR'
    mkdir "$root/cursopus-db-backup.lock" 2>/dev/null || fail 'backup lock unavailable'
    lock="$root/cursopus-db-backup.lock"
    work=$(mktemp -d "$root/cursopus-backup.XXXXXXXX")
}

# A FIFO pair keeps the exporting psql session open on Bash 3.2 as well as Linux.
source_psql() {
    # shellcheck disable=SC2016
    docker exec -i "$BACKUP_PG_CONTAINER" sh -c '
        exec psql -X -qAt -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:?}" -d "${POSTGRES_DB:?}"
    ' 2>/dev/null
}

capture() {
    stage snapshot
    local snapshot
    mkfifo "$work/in" "$work/out"
    source_psql <"$work/in" >"$work/out" &
    exporter=$!
    exec 3>"$work/in" 4<"$work/out"
    printf '%s\n' 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;' 'SELECT pg_export_snapshot();' >&3
    read -r -t 30 snapshot <&4 || fail 'snapshot export failed'
    [[ $snapshot =~ ^[A-Fa-f0-9]+-[A-Fa-f0-9]+-[0-9]+$ ]] || fail 'invalid snapshot id'

    stage dump
    # shellcheck disable=SC2016
    docker exec "$BACKUP_PG_CONTAINER" sh -c '
        exec pg_dump -Fc --no-owner --no-acl --snapshot="$1" -U "${POSTGRES_USER:?}" -d "${POSTGRES_DB:?}"
    ' sh "$snapshot" 2>/dev/null | age -r "$BACKUP_AGE_RECIPIENT" >"$work/db.dump.age" 2>/dev/null

    stage manifest
    {
        printf "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET TRANSACTION SNAPSHOT '%s';\n" "$snapshot"
        state_sql
        printf 'COMMIT;\n'
    } | source_psql >"$work/state"
    printf 'COMMIT;\n' >&3
    exec 3>&- 4<&-
    wait "$exporter"
    exporter=
    check_state "$work/state"
    local dump_hash manifest_hash
    dump_hash=$(digest "$work/db.dump.age")
    jq -c --arg sha "$dump_hash" --arg run "$run" \
        '. + {dump_sha256:$sha, run:$run}' "$work/state" |
        age -r "$BACKUP_AGE_RECIPIENT" >"$work/manifest.json.age" 2>/dev/null
    manifest_hash=$(digest "$work/manifest.json.age")
    printf '%s  db.dump.age\n%s  manifest.json.age\n' "$dump_hash" "$manifest_hash" >"$work/COMPLETE"
}

publish() {
    local dest=$1 file expected actual
    for file in db.dump.age manifest.json.age; do
        if [[ $dest == "$daily" ]]; then
            s3 put-object --key "$dest/$file" --body "$work/$file" >/dev/null
        else
            s3 copy-object --copy-source "$BACKUP_S3_BUCKET/$daily/$file" --key "$dest/$file" >/dev/null
        fi
        download "$dest/$file" "$work/verify"
        expected=$(digest "$work/$file")
        actual=$(digest "$work/verify")
        [[ $actual == "$expected" ]] || fail 'upload checksum mismatch'
        rm "$work/verify"
    done
    s3 put-object --key "$dest/COMPLETE" --body "$work/COMPLETE" >/dev/null
    log "$step verified run=$run"
}

validate "$@"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
run="$stamp-${work##*.}"
daily="$BACKUP_S3_PREFIX/daily/${stamp:0:4}/${stamp:4:2}/${stamp:6:2}/$run"
month="$BACKUP_S3_PREFIX/monthly/${stamp:0:4}-${stamp:4:2}"
capture
stage daily
publish "$daily"
stage monthly
markers=$(list_markers "$month")
if [[ -z $markers ]]; then
    publish "$month/$run"
else
    log 'monthly already complete'
fi
if [[ -n ${BACKUP_HEARTBEAT_URL:-} ]]; then
    stage heartbeat
    ping_url "$BACKUP_HEARTBEAT_URL"
fi
stage cleanup
