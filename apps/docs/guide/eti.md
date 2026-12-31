# Who is playing (ETI)

The page **Play → Who's playing what** shows which games run in the hall right now and who plays them. It helps
attendees find a game to join. The data comes from ETI, a small program on the attendees' PCs that reports the game
they start.

**Who can do it:** the `admin` sets it up. The `orga` group cleans up the list during the party.

## Set it up

1. Download the ETI client from [eti-lan.xyz](https://www.eti-lan.xyz/) before the party.
2. Offer it on the [downloads page](./downloads).
3. Point the name `launcher.lan` at the machine that runs LanLoft, as described in [The launcher.ini](#the-launcher-ini).
   ETI reads `http://launcher.lan/launcher.ini` by itself, and the file already tells it where to report the games, so
   the attendees enter nothing.

That's all. A game shows up once the [games list](./games#the-games-list) knows its ETI ID, which it does for most
games.

![Who is playing what](../../e2e/visual/__screenshots__/darwin/pages/playing.png)

## The launcher.ini

The ETI launchers look for `http://launcher.lan/launcher.ini` in the LAN and read the party's settings from it. LanLoft
serves that file, so you change it in LanLoft and not in the lan-server.

1. Point the name `launcher.lan` at the machine that runs LanLoft: a DNS entry on the router, or a line in dnsmasq
   (`address=/launcher.lan/<IP of the machine>`).
2. Open **System → Launcher**. The page lists the entries of the file, with the address the clients read it from, so
   you can check it. Change a value, add an entry of your own with **Add entry**, remove one with the bin, move one with
   the arrows, and click **Save**. A launcher reads the saved file at its next start. Until you save, the page marks
   the form **Unsaved changes**, **Discard changes** goes back to the saved file, and leaving the page asks first.
   When another admin saved in the meantime, the page says so and keeps your entries: saving again replaces their
   change, discarding shows it.
3. To use the file somewhere else, for example on a lan-server that serves it itself, click **Copy the saved
   launcher.ini**. It copies the saved file, so save your changes first.

Two entries need your attention:

- `lan_url` is the address the launcher opens for the party. It is `http://launcher.lan`, since LanLoft answers there.
- `stats_url` is where the old ETI launcher reports the games. It is `http://launcher.lan/api/gaming/playing/eti`, where
  LanLoft takes the reports. Change it only if LanLoft runs under another name.

The nine entries that the page starts with (`lan_title`, `lan_id`, `lan_url`, `force_lan_mode`, `force_http_only`,
`primary_color`, `motd`, `lan_server` and `stats_url`) can't be deleted, only changed. A value can't hold a brace or a
line break.

## LanLoft on a server on the internet

LanLoft and the lan-server can run on one server on the internet, for example under `intranet.mylanparty.com`, with
nginx in front of them. The launchers still ask for `http://launcher.lan`, so nginx answers that name too, over plain
HTTP: `.lan` is no public name and gets no certificate.

1. Let LanLoft's proxy listen on another port, so nginx can take 80 and 443. In the `.env`:

   ```sh
   LANLOFT_PORT=127.0.0.1:8080
   LANLOFT_URL=https://intranet.mylanparty.com
   ```

   With `127.0.0.1` the port is reachable from the server itself only, so nobody gets past nginx. The address the setup
   script prints doesn't apply then: open the party's site under its domain.

2. Add the two sites to nginx, e.g. in `/etc/nginx/conf.d/lanloft.conf`. This is for the lan-server of the setup
   (`COMPOSE_PROFILES=lan-server`, see below), which LanLoft's proxy serves as `launcher.lan`.

   ```nginx
   # The live updates are a websocket, which needs the upgrade headers.
   map $http_upgrade $connection_upgrade {
     default upgrade;
     ''      close;
   }

   # The party's site, over HTTPS.
   server {
     listen 443 ssl;
     http2 on;
     server_name intranet.mylanparty.com;

     ssl_certificate     /etc/letsencrypt/live/intranet.mylanparty.com/fullchain.pem;
     ssl_certificate_key /etc/letsencrypt/live/intranet.mylanparty.com/privkey.pem;

     # LanLoft checks the size of an upload itself, and a backup to restore can be large.
     client_max_body_size 0;

     location / {
       proxy_pass http://127.0.0.1:8080;
       proxy_http_version 1.1;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection $connection_upgrade;
       proxy_read_timeout 1h;
     }
   }

   server {
     listen 80;
     server_name intranet.mylanparty.com;
     return 301 https://$host$request_uri;
   }

   # The launchers, over plain HTTP. LanLoft's proxy tells launcher.lan apart itself, so with the lan-server of the
   # setup this is one location.
   server {
     listen 80;
     server_name launcher.lan;

     location / {
       proxy_pass http://127.0.0.1:8080;
       proxy_http_version 1.1;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection $connection_upgrade;
     }
   }
   ```

   With a lan-server that runs outside the setup, e.g. on port 8081 of this machine, nginx has to split `launcher.lan`
   itself. Replace the last `server` with this one, which repeats the headers in every location, as a `location` with
   its own `proxy_set_header` drops the ones of the `server`:

   ```nginx
   server {
     listen 80;
     server_name launcher.lan;

     # The launcher.ini and the reports of the old ETI client go to LanLoft.
     location = /launcher.ini {
       proxy_pass http://127.0.0.1:8080;
       proxy_http_version 1.1;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
     }
     location = /api/gaming/playing/eti {
       proxy_pass http://127.0.0.1:8080;
       proxy_http_version 1.1;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
     }
     # Everything else goes to the lan-server.
     location / {
       proxy_pass http://127.0.0.1:8081;
       proxy_http_version 1.1;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection $connection_upgrade;
     }
   }
   ```

   Get the certificate with certbot (`certbot --nginx -d intranet.mylanparty.com`), then run `nginx -t` and
   `systemctl reload nginx`.

3. Tell LanLoft to trust nginx, or every request seems to come from nginx and ten wrong passwords lock a name for
   everyone. nginx reaches LanLoft through Docker, so the address LanLoft sees is the gateway of its network,
   `172.31.250.1`. Add it as described in [A login is locked for everyone](./troubleshooting#a-login-is-locked-for-everyone).

4. In the hall, point `launcher.lan` at the public IP of the server: a DNS entry on the router, or
   `address=/launcher.lan/<public IP>` in dnsmasq.

5. On **System → Launcher**, set `lan_url` to `https://intranet.mylanparty.com`. `stats_url` stays
   `http://launcher.lan/api/gaming/playing/eti`.

Keep in mind:

- To the server, every attendee comes from the hall's one public IP.
- Downloads and the livestream go through the hall's internet line, so offer large files on a machine in the hall too.
- LanLoft can't reach the game servers in the hall. Run the [LAN agent](./game-servers#a-lanloft-hosted-online) there.
- The lan-server's own ports beyond its web address (e.g. the chat) need their own rules in the server's firewall.

## During the party

- An attendee clicks **That's me** on their PC, so their name shows instead of the PC's name.
- The `orga` group can **Link to user** a PC whose owner forgot.
- ETI only reports when a game starts and when it closes. A PC that crashed mid-game stays listed, and its chip shows
  since when: end its session with the stop button on its chip (**End session**). The stop button in the game's header
  ends the sessions of all its players. Only the sessions end, and a launcher that is still running reports its game
  again.

::: details The newer ETI launcher and its lan-server
The newer ETI launcher reports to the ETI lan-server instead of LanLoft. The setup can run the lan-server next to
LanLoft, which then reads its players and sessions:

1. In the `.env`, uncomment these two lines:

   ```sh
   COMPOSE_PROFILES=lan-server
   LAN_SERVER_DB_PATH=/data/lan-server/players.db
   ```

2. Run `docker compose up -d --wait`.

`launcher.lan` then shows the lan-server, apart from the launcher.ini and the reports of the old ETI client, which still
go to LanLoft. So on **System → Launcher**, set `lan_url` to the address of LanLoft, e.g. `http://<IP of the machine>`.
The lan-server's chat uses port 13339 of the machine. Its data sits in a volume of its own, which the
[backup](./backup) doesn't include.

The lan-server's own settings, `config.yaml`, sit in that volume too, so changes you make in its UI at `launcher.lan`
stay when the container is recreated. It starts with the login `admin` / `lan`, which every attendee can reach: change
the password right after the first start. To update the lan-server, pull the new image (`docker compose pull` and
`docker compose up -d --wait`); its update button in the UI is undone by the next container.

A lan-server that runs elsewhere on the same machine works too: in `docker-compose.yml`, replace the volume
`lan_server_data` under `volumes` of the backend with the lan-server's data folder, and set `LAN_SERVER_DB_PATH` without
the profile. An [update](./update) replaces `docker-compose.yml`: repeat this edit afterwards, the old file is kept as
`docker-compose.yml.old`. Don't make the folder read-only: the database needs to write its `-shm` file next to it.

LanLoft only reads that database and never changes it. Both kinds of client can run at the same time, but they don't
know each other: someone who runs both on one PC counts as two players.
:::
