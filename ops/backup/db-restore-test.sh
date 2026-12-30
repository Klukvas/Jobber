#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

base=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=ops/backup/lib.sh
source "$base/lib.sh"
work='' step=config
cleanup() {
    local status=$? id
    trap - EXIT
    set +e
    if [[ -n $work && -s $work/container ]]; then
        id=$(cat "$work/container")
        if [[ $id =~ ^[0-9a-f]{64}$ ]]; then
            docker rm -fv "$id" >/dev/null 2>&1 || { log 'restore container cleanup failed'; status=1; }
        else
            log 'invalid container id'
            status=1
        fi
    fi
    if [[ -n $work ]]; then rm -rf "$work" || status=1; fi
    if (( status != 0 )); then
        log "restore failed step=$step"
        "$base/notify-failure.sh" restore "$step"
    else
        log "restore verified schema=tables+migration counts=match elapsed=${SECONDS}s"
    fi
    exit "$status"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

validate() {
    [[ $# == 0 ]] || fail 'unexpected argument'
    require RESTORE_AGE_IDENTITY_FILE
    [[ $RESTORE_AGE_IDENTITY_FILE == /* && -f $RESTORE_AGE_IDENTITY_FILE &&
       -r $RESTORE_AGE_IDENTITY_FILE && -s $RESTORE_AGE_IDENTITY_FILE ]] || fail 'invalid RESTORE_AGE_IDENTITY_FILE'
    check_storage
    check_telegram
    check_tools cmp
    local root=${TMPDIR:-/tmp}
    [[ $root == /* && -d $root && -w $root ]] || fail 'invalid TMPDIR'
    work=$(mktemp -d "$root/cursopus-restore.XXXXXXXX")
}

choose_set() {
    local pattern="^$BACKUP_S3_PREFIX/(daily/[0-9]{4}/[0-9]{2}/[0-9]{2}|monthly/[0-9]{4}-[0-9]{2})/[0-9]{8}T[0-9]{6}Z-[A-Za-z0-9]{8}/COMPLETE$"
    local marker=${RESTORE_BACKUP_KEY:-} kind
    if [[ -z $marker ]]; then
        for kind in daily monthly; do
            marker=$(list_markers "$BACKUP_S3_PREFIX/$kind" | LC_ALL=C sort | tail -n 1)
            [[ -z $marker ]] || break
        done
        [[ -n $marker ]] || fail 'no completed backup found'
    fi
    [[ $marker =~ $pattern ]] || fail 'invalid RESTORE_BACKUP_KEY'
    key=${marker%/COMPLETE}
}

decrypt() {
    age -d -i "$RESTORE_AGE_IDENTITY_FILE" "$work/$1" 2>/dev/null
}

fetch() {
    local file dump_hash manifest_hash
    for file in COMPLETE manifest.json.age db.dump.age; do
        download "$key/$file" "$work/$file"
    done
    step=checksum
    dump_hash=$(digest "$work/db.dump.age")
    manifest_hash=$(digest "$work/manifest.json.age")
    printf '%s  db.dump.age\n%s  manifest.json.age\n' "$dump_hash" "$manifest_hash" |
        cmp -s - "$work/COMPLETE" || fail 'ciphertext checksum mismatch'
    step=decrypt
    decrypt manifest.json.age >"$work/manifest"
    check_state "$work/manifest"
    jq -e --arg sha "$dump_hash" --arg run "${key##*/}" \
        '.dump_sha256 == $sha and .run == $run' "$work/manifest" >/dev/null 2>&1 ||
        fail 'manifest mismatch'
}

restore() {
    local id
    step=container
    docker create --network none --cidfile "$work/container" --name "cursopus-restore-${work##*.}" \
        -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=restorecheck postgres:15-alpine >/dev/null
    id=$(cat "$work/container")
    [[ $id =~ ^[0-9a-f]{64}$ ]] || fail 'invalid container id'
    docker start "$id" >/dev/null
    wait_for_pg "$id"
    step=pg_restore
    decrypt db.dump.age | docker exec -i "$id" pg_restore -U postgres -d restorecheck \
        --exit-on-error --no-owner --no-acl >/dev/null 2>&1

    step=sanity
    state_sql | docker exec -i "$id" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d restorecheck \
        >"$work/restored" 2>/dev/null
    jq -e --slurpfile actual "$work/restored" \
        'del(.dump_sha256, .run) == $actual[0]' "$work/manifest" >/dev/null 2>&1 ||
        fail 'restored database differs from manifest'
    step=cleanup
}

validate "$@"
step=select
choose_set
step=download
fetch
restore
