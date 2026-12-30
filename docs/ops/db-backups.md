# Off-site PostgreSQL backups

The target recovery point is about **24 hours** when daily runs succeed. A missed run increases that window. Measure recovery time with a drill. This is a logical backup of one database. Cluster roles, grants, Redis, resume files in object storage, and point-in-time recovery via WAL are outside its scope. Keep separate recovery procedures for those resources.

Nothing installs or enables these jobs automatically. The VM needs only the public age recipient. **Keep the private identity off the production VM.** Use a separate recovery machine for drills.

## How it works

A persistent systemd timer runs at 03:17 UTC, catches up after downtime and sends output to journald. The oneshot service has a one-hour deadline and an `OnFailure` unit. This keeps database access local and avoids adding privileged GitHub Actions SSH access. Hosted schedules can also be delayed or dropped. A dead VM cannot send its own failure alert.

The script takes a local directory lock and runs `pg_dump -Fc --no-owner --no-acl` inside the PostgreSQL 15 container. It reads `POSTGRES_USER` and `POSTGRES_DB` there. The application stays online. A read-only repeatable-read transaction exports a snapshot. Both the dump and the manifest query import that snapshot, so concurrent writes cannot skew the counts. Avoid scheduling schema changes during the dump.

The custom archive streams through age. The encrypted JSON manifest records the run, PostgreSQL major, clean migration version and dirty flag, application table list, four exact row counts and the encrypted dump's SHA-256. Temporary metadata is private. Allow local space for two encrypted copies plus overhead. The single-object PUT and server-side COPY operations require each object to fit the provider's single-request limits (5 GB on S3).

```text
postgres/daily/YYYY/MM/DD/<UTC timestamp>-<random>/
postgres/monthly/YYYY-MM/<UTC timestamp>-<random>/
    db.dump.age
    manifest.json.age
    COMPLETE
```

For each set, the job downloads both ciphertexts and checks SHA-256 before writing `COMPLETE` last. This marker contains both checksums. The first successful run of a UTC month copies the encrypted objects into that month's directory. Later runs skip a completed month and retry an incomplete one. Use one writer per prefix. A failed monthly promotion can leave a valid daily set.

## Owner setup

1. Choose private off-site S3-compatible storage. Options include Hetzner Object Storage, Cloudflare R2, Backblaze B2 and AWS S3. Hetzner already stores resumes. Use a **separate bucket and separate credentials**, preferably in an independent account or failure domain. Check fees, region, lifecycle support, deletion protection and personal-data retention requirements before choosing.
2. Configure lifecycle expiration with administrator credentials and verify it. Create separate VM and recovery keys as described below.
3. On a trusted recovery machine, install age and generate an identity. Store an offline recovery copy and test access to it. Check that both machines support the recipient type. Transfer only the output of `age-keygen -y` to the VM.
4. Install the tools and scripts on each relevant host. Configure monitoring, run a backup, verify it from the recovery machine, then check both timers. Keep the recovery timer off the VM.

```bash
umask 077
mkdir -p "$HOME/.config/cursopus-backup"
age-keygen -o "$HOME/.config/cursopus-backup/identity.txt"
age-keygen -y "$HOME/.config/cursopus-backup/identity.txt"
```

### Bucket retention

With the example `postgres` prefix, save the following as `lifecycle.json`. Adapt both prefixes if changed. Expiration is based on object age, including incomplete uploads. Review existing rules first because the command replaces the bucket lifecycle configuration. Versioned buckets need additional noncurrent-version expiration settings to reclaim storage. Check compatibility with any immutable retention settings.

```json
{
  "Rules": [
    {"ID":"daily-30", "Status":"Enabled", "Filter":{"Prefix":"postgres/daily/"}, "Expiration":{"Days":30}},
    {"ID":"monthly-365", "Status":"Enabled", "Filter":{"Prefix":"postgres/monthly/"}, "Expiration":{"Days":365}}
  ]
}
```

Run from the administrator's machine using an authenticated CLI profile. Set `BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION` and `BACKUP_S3_BUCKET` first. Use the provider's lifecycle interface if it lacks this API.

```bash
aws --endpoint-url "$BACKUP_S3_ENDPOINT" --region "$BACKUP_S3_REGION" s3api put-bucket-lifecycle-configuration \
  --bucket "$BACKUP_S3_BUCKET" --lifecycle-configuration file://lifecycle.json
aws --endpoint-url "$BACKUP_S3_ENDPOINT" --region "$BACKUP_S3_REGION" s3api get-bucket-lifecycle-configuration \
  --bucket "$BACKUP_S3_BUCKET"
```

### VM key policy

A strictly write-only key cannot perform read-back verification or server-side monthly copies. This example grants the writer only PUT, GET and scoped LIST, with no delete or lifecycle administration. CopyObject requires GET on the source and PUT on the destination. Replace `example-backup-bucket` and adapt the prefix. Attach to a dedicated identity with no broader grants. Use the provider equivalent where IAM policies differ. For the recovery identity remove `s3:PutObject` and retain GET and LIST only.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject"],
      "Resource": [
        "arn:aws:s3:::example-backup-bucket/postgres/daily/*",
        "arn:aws:s3:::example-backup-bucket/postgres/monthly/*"
      ]
    },
    {
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::example-backup-bucket",
      "Condition": {"StringLike": {"s3:prefix": ["postgres/daily/*", "postgres/monthly/*"]}}
    }
  ]
}
```

PUT can overwrite known keys. Consider versioning or object lock to protect against a compromised writer. Checksums and age detect corruption. Anyone with the public recipient can encrypt a new archive, so restore only trusted sets and verify their provenance before a real recovery.

## Environment

Use root-owned files with mode `0600` outside the checkout. The scripts read process variables only. Use plain `NAME=value` entries with single quotes around shell-sensitive values. Never source application environment files.

| Both hosts | Value |
| --- | --- |
| `BACKUP_S3_ENDPOINT` | HTTPS origin without a trailing slash. HTTP on 127.0.0.1 is for local tests only. |
| `BACKUP_S3_REGION` | Provider signing region, lowercase letters, digits and hyphens |
| `BACKUP_S3_BUCKET` | Dedicated bucket, 3–63 lowercase letters, digits and hyphens |
| `BACKUP_S3_PREFIX` | Required, e.g. `postgres`. Slash-separated letters, digits, hyphens or underscores |
| `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | VM writer or separate recovery reader |
| `BACKUP_TELEGRAM_BOT_TOKEN`, `BACKUP_TELEGRAM_CHAT_ID` | Optional pair, dedicated bot token and numeric operator chat ID |

| Backup VM | Value |
| --- | --- |
| `BACKUP_ENABLED` | Only literal `true` runs the job. All other values exit successfully before access. |
| `BACKUP_PG_CONTAINER` | Required, `jobber-postgres` on the VM |
| `BACKUP_AGE_RECIPIENT` | Required public age recipient starting with `age1` |
| `BACKUP_HEARTBEAT_URL` | Optional secret HTTPS success URL |

| Recovery only | Value |
| --- | --- |
| `RESTORE_AGE_IDENTITY_FILE` | Absolute path to a readable age identity file, mode `0600` |
| `RESTORE_BACKUP_KEY` | Optional full object key ending in `/COMPLETE`, including the prefix and excluding bucket name. Empty selects latest daily, falling back to monthly if no daily marker exists. |

## Enable the VM backup

Run installation commands from the repository root on the intended host. The commands assume Debian or Ubuntu with Docker running and a recent AWS CLI. Install a compatible AWS CLI v2 separately if the package is unavailable. The service runs as root for Docker access. Keep installed files root-owned. Repeating the environment file installation replaces its contents.

```bash
sudo apt-get update
sudo apt-get install -y age awscli jq curl
sudo install -d -m 0755 /opt/cursopus-backup
sudo install -d -m 0700 /etc/cursopus-backup
sudo install -m 0755 ops/backup/{lib,db-backup,notify-failure}.sh /opt/cursopus-backup/
sudo install -m 0644 ops/backup/systemd/cursopus-db-backup{.service,.timer,-failure.service} /etc/systemd/system/
sudo install -m 0600 ops/backup/backup.env.example /etc/cursopus-backup/backup.env
sudoedit /etc/cursopus-backup/backup.env
```

Fill the required values and set `BACKUP_ENABLED=true`. Configure the optional alert pair and heartbeat. Then enable and check the first run.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now cursopus-db-backup.timer
sudo systemctl start cursopus-db-backup.service
sudo systemctl list-timers cursopus-db-backup.timer
sudo journalctl -u cursopus-db-backup.service -n 30 --no-pager
```

Confirm `daily verified` and either `monthly verified` or `monthly already complete`. Check both prefixes with the reader account and run the recovery drill below. A disabled run also exits zero, so check the log and the actual objects. If a forced shutdown left a lock, first verify that no backup process is running, then remove only the empty `cursopus-db-backup.lock` directory under the job's temporary directory.

### Failure notifications

The backup failure unit reads the last step from `/run/cursopus-backup/step`. Manual runs and the restore script call the notifier on failure. Telegram receives only a hostname, stage and step. With either credential missing the notifier logs a skip. To test routing intentionally, run `sudo systemctl start cursopus-db-backup-failure.service` and confirm receipt. Check its journal if delivery fails.

A successful verified backup pings the optional heartbeat URL. A failed ping fails the job. Configure an independent missed-ping alert, for example after 26 hours, so a VM outage, disabled job or broken Telegram route is visible. Monitor the monthly drill separately.

## Restore drill

Use a trusted separate host with Docker, Bash, age, AWS CLI, jq, curl and SHA-256 tools. Allow space for the encrypted download and a restored database. The drill verifies the two marker hashes, decrypts the manifest, checks the run and dump hash, then streams decryption into `pg_restore --exit-on-error --no-owner --no-acl`. The temporary `postgres:15-alpine` container uses `--network none` with no published ports. It checks the PostgreSQL major, application table list, migration version and clean state, and exact counts of `users`, `subscriptions`, `jobs` and `resume_builders`. The exit trap removes the container, anonymous volume and temporary files. Record elapsed time and investigate any nonzero exit. This drill has no live database destination.

### Manual laptop run

From the repository root, copy the example once and enter the **reader** credentials and absolute identity path. Set `RESTORE_BACKUP_KEY` to test a particular daily or monthly marker. Clear it to resume automatic selection. Source only your own trusted shell-compatible configuration in a subshell.

```bash
umask 077
mkdir -p "$HOME/.config/cursopus-backup"
install -m 0600 ops/backup/restore.env.example "$HOME/.config/cursopus-backup/restore.env"
vi "$HOME/.config/cursopus-backup/restore.env"
(
  set -a
  . "$HOME/.config/cursopus-backup/restore.env"
  set +a
  ops/backup/db-restore-test.sh
)
```

### Monthly Linux recovery host

Install only on a separate trusted recovery host. Provision the identity securely there, leaving a separate offline copy. The persistent timer runs on the first day of each month at 06:17 UTC. Its service has a two-hour deadline.

```bash
sudo apt-get update
sudo apt-get install -y age awscli jq curl
sudo install -d -m 0755 /opt/cursopus-backup
sudo install -d -m 0700 /etc/cursopus-backup
sudo install -m 0755 ops/backup/{lib,db-restore-test,notify-failure}.sh /opt/cursopus-backup/
sudo install -m 0644 ops/backup/systemd/cursopus-db-restore-test.{service,timer} /etc/systemd/system/
sudo install -m 0600 "$HOME/.config/cursopus-backup/identity.txt" /etc/cursopus-backup/identity.txt
sudo install -m 0600 ops/backup/restore.env.example /etc/cursopus-backup/restore.env
sudoedit /etc/cursopus-backup/restore.env
sudo systemctl daemon-reload
sudo systemctl start cursopus-db-restore-test.service
sudo journalctl -u cursopus-db-restore-test.service -n 30 --no-pager
sudo systemctl enable --now cursopus-db-restore-test.timer
sudo systemctl list-timers cursopus-db-restore-test.timer
```

### Optional GitHub Actions alternative

Only use this option if the owner accepts placing the recovery identity and decrypted data on a hosted runner. Restrict changes to trusted maintainers, protect the default branch and use a protected `db-recovery` environment restricted to the default branch. Store the reader credentials and multiline `RESTORE_AGE_IDENTITY` as environment secrets. Set the four storage variables named below and the repository variable `DB_RESTORE_TEST_ENABLED=true`. Review the runner's age version for compatibility first. GitHub emails workflow failure notifications according to the recipient's Actions notification settings. Confirm delivery with the responsible operator.

This optional snippet can be copied into a workflow by the owner. Both manual and scheduled runs are gated.

```yaml
name: Database restore drill
on:
  workflow_dispatch:
  schedule:
    - cron: "17 6 1 * *"
permissions:
  contents: read
jobs:
  restore:
    if: vars.DB_RESTORE_TEST_ENABLED == 'true' && github.ref_name == github.event.repository.default_branch
    environment: db-recovery
    runs-on: ubuntu-latest
    timeout-minutes: 120
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - run: sudo apt-get update && sudo apt-get install -y age jq
      - name: Verify latest backup
        shell: bash
        env:
          BACKUP_S3_ENDPOINT: ${{ vars.BACKUP_S3_ENDPOINT }}
          BACKUP_S3_REGION: ${{ vars.BACKUP_S3_REGION }}
          BACKUP_S3_BUCKET: ${{ vars.BACKUP_S3_BUCKET }}
          BACKUP_S3_PREFIX: ${{ vars.BACKUP_S3_PREFIX }}
          BACKUP_S3_ACCESS_KEY_ID: ${{ secrets.BACKUP_S3_ACCESS_KEY_ID }}
          BACKUP_S3_SECRET_ACCESS_KEY: ${{ secrets.BACKUP_S3_SECRET_ACCESS_KEY }}
          RESTORE_AGE_IDENTITY: ${{ secrets.RESTORE_AGE_IDENTITY }}
        run: |
          set -Eeuo pipefail
          umask 077
          export RESTORE_AGE_IDENTITY_FILE="$RUNNER_TEMP/recovery.agekey"
          trap 'rm -f "$RESTORE_AGE_IDENTITY_FILE"' EXIT
          printf '%s\n' "$RESTORE_AGE_IDENTITY" > "$RESTORE_AGE_IDENTITY_FILE"
          unset RESTORE_AGE_IDENTITY
          ops/backup/db-restore-test.sh
```

## Rollback

On the VM, disable scheduling, stop a running job, remove the units and unset `BACKUP_ENABLED` (or set it to `false`) in the file opened below. Disable the external heartbeat monitor if intentionally retiring backups.

```bash
sudo systemctl disable --now cursopus-db-backup.timer
sudo systemctl stop cursopus-db-backup.service cursopus-db-backup-failure.service
sudo rm -f /etc/systemd/system/cursopus-db-backup{.service,.timer,-failure.service}
sudo systemctl daemon-reload
sudoedit /etc/cursopus-backup/backup.env
```

On the recovery host only, remove its schedule separately.

```bash
sudo systemctl disable --now cursopus-db-restore-test.timer
sudo systemctl stop cursopus-db-restore-test.service
sudo rm -f /etc/systemd/system/cursopus-db-restore-test.{service,timer}
sudo systemctl daemon-reload
```

If the optional workflow was added, unset the repository variable with `gh variable delete DB_RESTORE_TEST_ENABLED` from an authenticated checkout, and remove the recovery secrets when retiring the workflow. Revoke unused storage and alert credentials. Preserve the offline identity for retained backups. Existing objects continue to expire under the bucket lifecycle rules.

## Local integration check

Run `ops/backup/test/e2e.sh` with local Docker, `postgres:15-alpine`, `minio/minio` and the command-line tools above including `age-keygen`. It creates synthetic data and temporary credentials, binds MinIO only to loopback, checks backup and restore behavior and removes its disposable resources.

`E2E_POSTGRES_IMAGE` selects the source database image (default `postgres:15-alpine`). Use a compatible PostgreSQL 15 image. The isolated restore still uses `postgres:15-alpine`. `E2E_MINIO_IMAGE` selects the storage image (default `minio/minio`). To run with Chainguard MinIO, use

```bash
E2E_MINIO_IMAGE=cgr.dev/chainguard/minio ops/backup/test/e2e.sh
```
