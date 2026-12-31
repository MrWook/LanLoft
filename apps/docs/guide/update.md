# Update

A new LanLoft version brings fixes and features. Update at home, a few days before the party, not on site.

**Who can do it:** whoever has access to the machine that runs LanLoft.

1. Take a [backup](./backup).
2. Look up the newest version on the [releases page](https://github.com/MrWook/LanLoft/releases).
3. In the `.env` of the LanLoft folder, set `LANLOFT_VERSION` to it, e.g. `LANLOFT_VERSION=1.4.0`.
4. Run:

   ```sh
   docker compose pull
   docker compose up -d --wait
   ```

5. Open LanLoft and check that it works.

The database and the files stay. LanLoft updates the database itself when it starts.

## Go back

1. Set `LANLOFT_VERSION` back to the version before.
2. Run the two commands again.
3. [Restore](./backup#restore) the backup from step 1. An older version can't read a database the newer one updated.

::: details `latest`
`LANLOFT_VERSION=latest` takes the newest version on every `docker compose pull`. That's handy, but an update may then
happen when you least expect it. A fixed version is safer.
:::
