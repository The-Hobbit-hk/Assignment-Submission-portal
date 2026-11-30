# Production backups (local)

Periodic local backups of the **production** Supabase database and Storage buckets,
so data can be recovered if something is lost/corrupted on prod.

> ⚠️ Backups contain **PII and credential hashes**. They are written to `backups/`
> which is git-ignored. Keep them on an encrypted disk and never commit or share them.

## What gets backed up

Into `backups/db/<timestamp>/` and `backups/storage/live/`:

- **Database**
  - `public.sql` (or `schema.sql` + `data.sql`) — real SQL dump, when `pg_dump` or the
    Supabase CLI is available. Best for a full restore.
  - `data.json` — Prisma export of every table. Always written as a guaranteed fallback.
- **Storage** — incremental mirror of Supabase `uploads` and `event-registrations`,
  plus both Cloudflare R2 buckets. Public R2 objects land in
  `backups/storage/live/uploads/`. Private R2 objects land in
  `backups/storage/live/event-registrations/`. Each run only downloads
  **new or size-changed** objects; existing local files are never deleted.
  A failed or empty R2 listing does not wipe the mirror and is not recorded
  as a successful zero-object sync.
- **Readable names** (optional) — `npm run backup:storage:readable` builds
  `backups/storage/readable/` with club / month / member labels from the DB
  dump. The UUID `live/` mirror is left unchanged (needed for restore).

## Prerequisites

In `.env.local` (already present, plus one addition):

- `DIRECT_URL` — direct Postgres connection (port 5432). Used for SQL dumps. ✅ present
- `DATABASE_URL` — pooled connection. ✅ present
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service role key. Used for the Supabase half of the storage backup.
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_PUBLIC`, `R2_BUCKET_PRIVATE` — required for the R2 half. Server-side only.

Optional, for the highest-fidelity SQL dump (recommended):

- Install **PostgreSQL client tools** (`pg_dump`) — https://www.postgresql.org/download/windows/
  (add the `bin` folder to PATH), **or** the **Supabase CLI** — https://supabase.com/docs/guides/cli
- Without either, the JSON export still captures all table data.

## Run a backup

```powershell
npm run backup            # database + storage + prune old backups
npm run backup:db         # database only
npm run backup:storage    # storage only
```

Retention: keeps the most recent `BACKUP_RETENTION` **database** snapshots (default **14**).
The storage mirror under `backups/storage/live` is **not** pruned.

```powershell
$env:BACKUP_RETENTION = "30"; npm run backup
```

## Automate (daily, Windows Task Scheduler)

```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup-backup-task.ps1            # daily 02:00
powershell -ExecutionPolicy Bypass -File scripts/setup-backup-task.ps1 -Time "23:30"
```

Manage the task:

```powershell
Start-ScheduledTask -TaskName "Rac3131 DB Backup"                       # run now
Unregister-ScheduledTask -TaskName "Rac3131 DB Backup" -Confirm:$false  # remove
```

## Restore

### Database — from SQL dump (preferred)

Restore into a **fresh / staging** database first and verify before touching prod.

```powershell
# public.sql (pg_dump plain SQL)
psql "<TARGET_DIRECT_URL>" -f backups/db/<timestamp>/public.sql

# Supabase CLI dump (schema then data)
psql "<TARGET_DIRECT_URL>" -f backups/db/<timestamp>/schema.sql
psql "<TARGET_DIRECT_URL>" -f backups/db/<timestamp>/data.sql
```

### Database — from JSON export (fallback)

`data.json` is `{ "ModelName": [ ...rows ] }`. Re-import with a small script that
`upsert`s per model in FK-safe order (parents before children). Use this only when no
SQL dump exists; SQL restore is strongly preferred for referential integrity.

### Storage

Re-upload the mirrored files from `backups/storage/live/uploads/` to the public R2 bucket
and `backups/storage/live/event-registrations/` to the private R2 bucket. Keep the object
key that follows the local folder name. Do not delete the local mirror to “refresh” it.

## Also recommended

Enable Supabase's own **daily backups / PITR** (Pro plan) as a second line of defense.
The local copy here is your offline safety net.
