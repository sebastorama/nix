---
name: sync-metabov
description: Pull a fresh dump of metabov_local from the field laptop (laptop-mvmrdvns, over Tailscale) and load it into the local metabov_local. Use when asked to sync, pull, refresh, or "dump again" the metabov database.
---

# Sync metabov_local from the field laptop

Pull the production `metabov_local` from the Windows field laptop and replace the local `metabov_local` with it.

## Facts

- Remote: Tailscale peer `laptop-mvmrdvns`, IP `100.102.7.83`. SSH lands in WSL2 Ubuntu, user `sebastorama`.
- Remote Postgres: `psql`/`pg_dump` as `-U postgres -h localhost`, database `metabov_local`. No password prompt.
- Remote dump folder: `~/metabov_dump`.
- Local dump folder (destination): `/Users/sebastorama/Library/CloudStorage/Dropbox-GiachetoAgropec/Sebastião Ferreira/dev/metabov-electron-zephyrus`
- Local Postgres: `-h localhost -U postgres`, database `metabov_local`.
- File naming: UTC timestamp, `$(date -u +%Y%m%dT%H%M%S).sql`, e.g. `20261208T182008.sql`. Generate it on the remote.
- Tailscale CLI on this Mac: `/Applications/Tailscale.app/Contents/MacOS/Tailscale`.
- Remote prints `setlocale`/`perl locale` warnings. They are harmless: prefix remote commands with `export LC_ALL=C.UTF-8;` and filter with `grep -v setlocale`.
- `weight_records` changes fastest. Use it to tell whether there is new data.

## Steps

1. **Reachability.** Run `ssh -o ConnectTimeout=45 100.102.7.83 'echo ok'`. If it times out, check `Tailscale status | grep mvmrdvns`. If the peer is offline, retry once. If it is still offline, stop and tell the user the laptop is offline (asleep, Tailscale disconnected or WSL not running). Do not keep retrying.

2. **Is there anything new?** Compare remote and local:

   ```sql
   select count(*), max(created_at), max(updated_at) from weight_records
   ```
   If both sides match, do not dump. Tell the user the remote has nothing new and show the latest `weight_records` timestamp.

3. **Dump on the remote** (clean, drop and create the database, no owner):

   ```bash
   ssh -o ConnectTimeout=45 100.102.7.83 'export LC_ALL=C.UTF-8; cd ~/metabov_dump && f=$(date -u +%Y%m%dT%H%M%S).sql && pg_dump --clean --if-exists --create --no-owner --no-acl -U postgres -h localhost -d metabov_local > "$f" && echo "$f" && sha256sum "$f"'
   ```

4. **Copy it to the local dump folder** with `scp 100.102.7.83:metabov_dump/<file> ./`. Then check that `shasum -a 256 <file>` matches the remote hash.

5. **Load it locally.** The dump drops and recreates `metabov_local`, so it must connect to the `postgres` database. The local app usually holds idle connections, which would block `DROP DATABASE`. Terminate them in the same psql session, immediately before the dump runs:

   ```bash
   { echo "select pg_terminate_backend(pid) from pg_stat_activity where datname='metabov_local' and pid <> pg_backend_pid();"; cat <file>; } \
     | psql -h localhost -U postgres -d postgres -v ON_ERROR_STOP=1 -q > <scratchpad>/restore.log 2>&1
   ```
   A non-zero exit or any `ERROR`/`FATAL` in the log is a failure. Report it.

6. **Verify.** Re-run the step 2 query on both sides. Also compare counts for `bovines` and `weighting_sessions`. They must match.

## Report

Include:
- the file name,
- whether the checksums matched,
- the `weight_records` count before and after, with the new record count,
- the latest `weight_records` timestamp,
- whether local connections were terminated (the app may need to reconnect).
