# Backup and restore

A backup saves the database and the uploaded files. Take one before every [update](./update), and at the end of the
party.

**Who can do it:** downloading a backup needs the permission **Download and restore backups**, a restore needs a super
user. For the script you need access to the machine that runs LanLoft.

The backup is one file named like `lanloft-backup-2026-12-08-1430.tar.gz` (the time is UTC). It holds the database, the
uploads and the LanLoft version that made it. A file from the settings and a file from the script are the same, so you
can restore either with either.

::: warning Keep it safe
The backup holds every user's password hash and the private key of the push notifications. The SQL file of **Database
only (SQL)** holds both as well. Don't put either on a shared drive.
:::

::: tip Disk space
A backup is written on the server first and then sent, so the server needs free space of about the size of the backup
while it makes one. Before packing the uploads it notes them as they are by hard links, which take no space of their
own, so a file changed meanwhile does not break the backup; only a disk without hard links gets a full copy of the
uploads for that time. A restore needs free space of about twice the size of the backup: once for the uploaded file and
once for its unpacked content, as the current uploads stay until the backup's take their place. The uploads take most of it, the game downloads above all.
LanLoft also keeps a reserve free (the larger of 1 GiB and 5 % of the disk) and refuses a backup, a restore or an upload that would eat into it, with the message "There is not enough free storage space for this", before it stores anything. An upload or a restore file that arrives without a length is only stopped once the disk runs out of space, and what it wrote so far is removed.
:::

## In the settings

Open **System → Settings** and the tab **Maintenance**. It has a card per task:

- **Download backup** (card **Backup**): the browser downloads the backup and shows it in its downloads. A big one
  with many game downloads takes a while, as the server packs it first. If the download fails, the browser shows it
  there, not LanLoft.
- **Restore backup** (card **Restore**, super users only): download a backup of the current data first, then pick a
  backup file, type `RESTORE` and confirm. See [Restore](#restore).

**Database only (SQL)** below the backup downloads only the database as an SQL file named like
`lanloft-2026-12-08.sql`, without the uploaded files. It is no backup: **Restore backup** doesn't take it.

## With the script

In the LanLoft folder, run:

```sh
# Linux, macOS
sh setup.sh backup

# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File setup.ps1 backup
```

The file lands in the folder you run it in. A second backup within the same minute gets a number at the end, e.g.
`lanloft-backup-2026-12-08-1430-2.tar.gz`, instead of replacing the first.

## Restore

A restore replaces **everything**: the database, the uploads and the push notification keys, with the ones of the
backup. Use it to go back after a failed update or to move LanLoft to another machine.

LanLoft refuses a backup from a newer LanLoft and a file it doesn't know. A backup from an older LanLoft works, as
LanLoft updates the database itself.

**In the settings:** click **Restore backup**, pick the file, type `RESTORE` and click **Restore**. LanLoft restarts,
and every open page reloads on its own. The upload has no size limit, so a big backup takes as long as the network
needs for it.

While a restore runs, LanLoft refuses every change, e.g. a new order or a tournament result, and asks to try again once
the page has reloaded. A backup and a restore never run at the same time, whether you start them in the settings or with
the script: the one started second is refused with a message to try again once the other is finished, and changes
nothing. The party simulation pauses. After the restore everyone has to log in again, as the users and
their passwords are now the ones of the backup.

**With the script:**

```sh
# Linux, macOS
sh setup.sh restore lanloft-backup-2026-12-08-1430.tar.gz

# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File setup.ps1 restore lanloft-backup-2026-12-08-1430.tar.gz
```

The script asks you to type `yes` first. It stops LanLoft for the restore and starts it again afterwards, so it also
works when LanLoft doesn't start any more. If the restore can't even start, e.g. because the disk is full or Docker
can't read the file, nothing was replaced: the script says so and starts LanLoft again.

::: warning When a restore fails part way
If the restore stops after it replaced the database in part, e.g. because the disk is full, the data is neither the old
one nor the backup's. LanLoft then says that the restore stopped halfway:

- **In the settings,** LanLoft restarts as after a finished restore, so it never keeps running on half a database. It
  may not come back then, so use the script for the next try.
- **With the script,** it prints `The restore stopped halfway` and leaves LanLoft stopped.

Free the space and run the restore again with the same file through the script. That replaces the database and the
uploads as a whole and fixes it. A restore that LanLoft refuses before, e.g. a backup of a newer LanLoft, changes
nothing.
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
