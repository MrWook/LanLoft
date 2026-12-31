# Update

A new LanLoft version brings fixes and features. Update at home, a few days before the party, not on site.

**Who can do it:** whoever has access to the machine that runs LanLoft.

## With the script

1. Open **System → Settings**. When a newer version exists, the **General** tab shows an info box with a link to the
   **Maintenance** tab. The **Maintenance** tab shows the running version and, when a newer one exists, says
   "1.5.0 is available", links the release notes and shows the command to run. Without internet, it shows only the
   running version.
2. In the LanLoft folder on the machine, run the command from the **Maintenance** tab, or the one for your system:

   ```sh
   # Linux, macOS
   sh setup.sh update

   # Windows (PowerShell)
   powershell -ExecutionPolicy Bypass -File setup.ps1 update
   ```

   Add a version to update to that one, e.g. `sh setup.sh update 1.4.0`. Without one, the script takes the newest
   release.

3. Open LanLoft and check that it works.

The script takes a [backup](./backup) first and tells you its file name. Then it replaces `docker-compose.yml` with the
one of the new version, sets `LANLOFT_VERSION` in the `.env`, downloads the new images and restarts LanLoft. A new
version may bring services or settings the old compose file lacks, e.g. the lan-server, so the file has to match. The update
overwrites `docker-compose.yml`, so settings belong in the `.env` where possible. Edits you made to the file itself,
e.g. the network range or the proxy address from [Troubleshooting](./troubleshooting), are gone from the new one. The
script keeps the previous file as `docker-compose.yml.old` and says so: look at it and make those edits again, then run
`docker compose up -d --wait`. The database and the files stay. LanLoft updates the database itself when
it starts.

If a download fails, e.g. because the internet is gone or the version doesn't exist, the script puts the old
`.env` and `docker-compose.yml` back and LanLoft keeps running as before.

If the backup is refused because the disk is too full, the script stops before anything changes, so LanLoft keeps running as before. Free up space first, see [Troubleshooting](./troubleshooting).

When the backend isn't running, there is nothing to back up. The script then asks before it goes on.

## By hand

1. Take a [backup](./backup).
2. Look up the newest version on the [releases page](https://github.com/MrWook/LanLoft/releases).
3. Download the `docker-compose.yml` of that version, e.g. from
   `https://raw.githubusercontent.com/MrWook/LanLoft/v1.4.0/docker-compose.yml`, over the one in the LanLoft folder.
4. In the `.env` of the LanLoft folder, set `LANLOFT_VERSION` to it, e.g. `LANLOFT_VERSION=1.4.0`.
5. Run:

   ```sh
   docker compose pull
   docker compose up -d --wait
   ```

6. Open LanLoft and check that it works.

## Go back

An older version can't read a database the newer one updated. So switch to the older version first, then restore the
backup the update took: its file names the older version, so the older LanLoft accepts it.

1. Update to the version before. The script takes another backup of the current state, which does no harm:

   ```sh
   # Linux, macOS
   sh setup.sh update 1.3.0

   # Windows (PowerShell)
   powershell -ExecutionPolicy Bypass -File setup.ps1 update 1.3.0
   ```

2. [Restore](./backup#restore) the backup the update took:

   ```sh
   # Linux, macOS
   sh setup.sh restore lanloft-backup-2026-12-08-1430.tar.gz

   # Windows (PowerShell)
   powershell -ExecutionPolicy Bypass -File setup.ps1 restore lanloft-backup-2026-12-08-1430.tar.gz
   ```

By hand, put the `docker-compose.yml` of the version before back, set `LANLOFT_VERSION` back to it and run the two
commands of the update again, then restore the
backup as described [here](./backup#by-hand).

::: details `latest`
`LANLOFT_VERSION=latest` takes the newest version on every `docker compose pull`. That's handy, but an update may then
happen when you least expect it. A fixed version is safer.
:::
