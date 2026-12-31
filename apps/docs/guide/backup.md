# Backup and restore

A backup saves the database and the uploaded files. Take one before every [update](./update), and at the end of the
party.

**Who can do it:** whoever has access to the machine that runs LanLoft.

## The quick way

Open **System → Settings** and click **Export database**. The browser downloads the database. This doesn't include the
uploaded files (downloads, images).

## The full backup

In the LanLoft folder, run:

```sh
docker compose exec mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mariadb-dump -uroot lanloft > /tmp/lanloft.sql'
docker compose cp mysql:/tmp/lanloft.sql lanloft.sql
docker compose exec mysql rm /tmp/lanloft.sql
docker compose cp backend:/data/uploads uploads
```

You get the file `lanloft.sql` (the database) and the folder `uploads` (the files). The folder `uploads` must not exist
yet.

::: warning Keep it safe
The backup holds every user's password hash. Don't put it on a shared drive.
:::

## Restore

With LanLoft running, in the folder with `lanloft.sql` and `uploads`:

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
