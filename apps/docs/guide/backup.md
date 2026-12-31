# Backup and restore

A backup saves the database and the uploaded files. Take one before every [update](./update), and at the end of the
party.

**Who can do it:** downloading a backup needs the permission **Download and restore backups**, a restore needs a super
user. For the script you need access to the machine that runs LanLoft.

The backup is one file named like `lanloft-backup-2026-12-08-1430.tar.gz` (the time is UTC). It holds the database, the
uploads and the LanLoft version that made it. A file from the settings and a file from the script are the same, so you
can restore either with either.

::: warning Keep it safe
The backup holds every user's password hash. Don't put it on a shared drive.
:::

## In the settings

Open **System → Settings**. The card **Maintenance** has the buttons:

- **Download backup:** the browser downloads the backup. A big one with many game downloads takes a while.
- **Restore backup:** pick a backup file, type `RESTORE` and confirm. See [Restore](#restore).

**Export database** next to it downloads only the database as an SQL file, without the uploaded files.

## With the script

In the LanLoft folder, run:

```sh
# Linux, macOS
sh setup.sh backup

# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File setup.ps1 backup
```

The file lands in the folder you run it in.

## Restore

A restore replaces **everything**: the database, the uploads and the push notification keys, with the ones of the
backup. Use it to go back after a failed update or to move LanLoft to another machine.

LanLoft refuses a backup from a newer LanLoft and a file it doesn't know. A backup from an older LanLoft works, as
LanLoft updates the database itself.

**In the settings:** click **Restore backup**, pick the file, type `RESTORE` and click **Restore**. LanLoft restarts,
and every open page reloads on its own. If the restored database doesn't know your user, you have to log in again.

**With the script:**

```sh
# Linux, macOS
sh setup.sh restore lanloft-backup-2026-12-08-1430.tar.gz

# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File setup.ps1 restore lanloft-backup-2026-12-08-1430.tar.gz
```

The script asks you to type `yes` first.

::: warning When a restore fails part way
If the restore stops after it started, e.g. because the disk is full, the database may already be replaced. Free the
space and run the restore again with the same file. That fixes it.
:::

## By hand

These commands do the same without the script, and the result is the old format: `lanloft.sql` and the folder `uploads`
instead of one file. The script can't restore it.

Back up, in the LanLoft folder:

```sh
docker compose exec mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mariadb-dump -uroot lanloft > /tmp/lanloft.sql'
docker compose cp mysql:/tmp/lanloft.sql lanloft.sql
docker compose exec mysql rm /tmp/lanloft.sql
docker compose cp backend:/data/uploads uploads
```

The folder `uploads` must not exist yet. To restore, with LanLoft running, in the folder with `lanloft.sql` and
`uploads`:

```sh
docker compose cp lanloft.sql mysql:/tmp/lanloft.sql
docker compose exec mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mariadb -uroot lanloft < /tmp/lanloft.sql && rm /tmp/lanloft.sql'
docker compose cp uploads/. backend:/data/uploads
docker compose exec -u root backend chown -R node:node /data/uploads
```

::: details Why the commands look like this
The database lives in the Docker volume `mariadbdata`, the files in `backend_uploads`. The commands copy files with
`docker compose cp` instead of `>` or `<`, so they work the same in PowerShell, which would change the bytes. The last
line gives the files back to the user `node`, which the backend runs as.
:::
