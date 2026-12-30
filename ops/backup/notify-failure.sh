#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
# shellcheck source=ops/backup/lib.sh
source "$(dirname "$0")/lib.sh"

if [[ -z ${BACKUP_TELEGRAM_BOT_TOKEN:-} || -z ${BACKUP_TELEGRAM_CHAT_ID:-} ]]; then
    log 'Telegram alert skipped (missing BACKUP_TELEGRAM_BOT_TOKEN or BACKUP_TELEGRAM_CHAT_ID)'
    exit 0
fi
check_telegram
stage=${1:-backup}
step=${2:-service}
if [[ $# == 0 && -r /run/cursopus-backup/step ]]; then
    read -r step < /run/cursopus-backup/step || step=service
fi
[[ $stage == backup || $stage == restore ]] || fail 'invalid alert stage'
[[ $step =~ ^[a-z_]{1,32}$ ]] || step=service
host=$(hostname -s) || host=unknown
[[ $host =~ ^[A-Za-z0-9._-]+$ ]] || host=unknown
ping_url "https://api.telegram.org/bot$BACKUP_TELEGRAM_BOT_TOKEN/sendMessage" \
    --data-urlencode "chat_id=$BACKUP_TELEGRAM_CHAT_ID" \
    --data-urlencode "text=Database $stage failed on $host (step=$step)" || fail 'Telegram alert failed'
