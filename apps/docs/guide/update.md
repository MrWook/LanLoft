# Update

A new LanLoft version brings fixes and features. Update at home, a few days before the party, not on site.

**Who can do it:** whoever has access to the machine that runs LanLoft.

## With the script

1. Open **System → Settings**. The card **Maintenance** shows the running version. When a newer one exists, it says
   "1.5.0 is available", links the release notes and shows the command to run. Without internet, the card shows
   only the running version.
2. In the LanLoft folder on the machine, run the command from the card, or the one for your system:

   ```sh
   # Linux, macOS
   sh setup.sh update

   # Windows (PowerShell)
   powershell -ExecutionPolicy Bypass -File setup.ps1 update
   ```

   Add a version to update to that one, e.g. `sh setup.sh update 1.4.0`. Without one, the script takes the newest
   release.

3. Open LanLoft and check that it works.

The script takes a [backup](./backup) first and tells you its file name. Then it sets `LANLOFT_VERSION` in the `.env`,
downloads the new images and restarts LanLoft. The database and the files stay. LanLoft updates the database itself when
it starts.

If the download fails, e.g. because the internet is gone, the script sets the old version back in the `.env` and
LanLoft keeps running as before.

When the backend isn't running, there is nothing to back up. The script then asks before it goes on.

## By hand

1. Take a [backup](./backup).
2. Look up the newest version on the [releases page](https://github.com/MrWook/LanLoft/releases).
3. In the `.env` of the LanLoft folder, set `LANLOFT_VERSION` to it, e.g. `LANLOFT_VERSION=1.4.0`.
4. Run:

   ```sh
   docker compose pull
   docker compose up -d --wait
   ```

5. Open LanLoft and check that it works.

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

By hand, set `LANLOFT_VERSION` back to the version before and run the two commands of the update again, then restore the
backup as described [here](./backup#by-hand).

::: details `latest`
`LANLOFT_VERSION=latest` takes the newest version on every `docker compose pull`. That's handy, but an update may then
happen when you least expect it. A fixed version is safer.
:::
