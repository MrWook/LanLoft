# Troubleshooting

## "ports are not available"

Another program uses the port. Set `LANLOFT_PORT` in `.env` to a free one, see
[Port 80 is taken](./before-the-party#on-site).

## "Pool overlaps with other one on this address space"

LanLoft's internal network (`172.31.250.0/24`) collides with a network of the machine, often a VPN.

1. Open `docker-compose.yml`.
2. Replace `172.31.250` with a free range like `172.30.250` in all three places: the `subnet`, the proxy's
   `ipv4_address` and `APP_TRUST_PROXY`.
3. Run `docker compose up -d --wait` again.

An [update](./update) replaces `docker-compose.yml`. Repeat these steps afterwards, the old file is kept as
`docker-compose.yml.old`.

## A login is locked for everyone

After 10 wrong passwords within 15 minutes LanLoft locks the tries of that name from that address, until the 15 minutes
are over or the password is changed (for example by the [help desk](./help-desk#forgotten-passwords)). Out of the box the
address is the attendee's own: the backend trusts the proxy of `docker-compose.yml` (`APP_TRUST_PROXY`) to name it.

If you put another proxy in front of LanLoft, for example one for HTTPS, every request comes from that proxy, and wrong
passwords from one attendee lock the name for all of them. Make both proxies pass the real address on:

1. Open `docker-compose.yml`.
2. In the Caddyfile under `configs`, add the address of your proxy to the block at the top:
   ```
   {
     admin off
     servers {
       trusted_proxies static <address of your proxy>
     }
   }
   ```
3. Add the same address to `APP_TRUST_PROXY` of the backend, after a comma:
   `APP_TRUST_PROXY: "172.31.250.10,<address of your proxy>"`.
4. Your proxy has to send `X-Forwarded-For`. Most do this by default.
5. Run `docker compose up -d --wait` again.

An [update](./update) replaces `docker-compose.yml`. Repeat these steps afterwards, the old file is kept as
`docker-compose.yml.old`.

## A container is "unhealthy"

`docker compose up -d --wait` stops with an unhealthy container. The log names the reason:

```sh
docker compose logs backend   # or mysql, frontend, proxy
```

## Somebody forgot their password

An admin sets a new one under **System → Users**: edit the user, type a password and tick **Has to choose a new password
at the next login**. See [Accounts](./accounts).

## Notifications don't work

Push notifications need HTTPS. LanLoft makes the keys itself. See
[Push notifications](./announcements-screen#push-notifications).

## A page says "Offline"

The device lost the connection to LanLoft, the live updates stayed down for a few seconds, or LanLoft could not be reached while the device still reports a network (the page then checks once, a few seconds after it opened, and again every 15 seconds). The rules, FAQ, timetable,
seating plan, attendees, downloads, game servers, game guides and the poll then open from what the device saw on its
last visit, marked "Offline: last loaded 21:14". Voting, picking a seat and following a game are locked until the
connection is back, and the page refreshes by itself then. Every other page, and a page the device never visited, shows
"You are offline" with a button to try again.

The saved pages belong to the account that visited them. Logging out, and logging in as another account, deletes them, so
a shared PC never shows the pages of the previous attendee. A page also needs a first visit with a connection, and works
only over HTTPS or on `localhost`, like [push notifications](#notifications-dont-work).

## The big screen goes to sleep

Over plain `http` the browser can't keep the display awake. Turn off the display's sleep in the operating system or in
the kiosk browser.

## The game servers show "Not checked yet"

LanLoft hasn't reached the server yet, or a LAN agent token is set but no agent with the poll role reports. See
[Game servers](./game-servers).

## The emoji picker shows only a short list

The chat's emoji picker stores its emojis in the browser and checks for a new version by the `ETag` header of its data
file. Over plain `http` without that header the browser can't do the check, and the chat shows a short list of common
emojis instead. The proxy of `docker-compose.yml` passes the header on; a proxy of your own in front of LanLoft has to
keep it, or serve LanLoft over HTTPS.

## The disk is full

Uploads (downloads, sponsor logos, pictures) and the database share the disk of the server with a full backup that
the admin area or `setup.sh backup` writes there. Old backups you keep on the server fill it fastest.

LanLoft keeps a reserve free (the larger of 1 GiB and 5 % of the disk). Once the free space drops below the larger of
10 % of the disk and 5 GiB, every admin gets a notification, once, and the **Storage space** card in the settings (Maintenance
tab) shows a warning. It sends the notification again only after the free space climbed 1 GiB above that limit and dropped again,
so a disk that hovers around the limit warns once. A LanLoft that starts on a disk that is already low warns too,
unless it had warned before the restart.

Once an upload, a restore or a backup would eat into the reserve, LanLoft refuses it with "There is not enough free
storage space for this", before anything is written. An upload that arrives in chunks without a stated length can't be
checked up front, only by the limits of the upload itself. Apart from a picture pasted into a text that no text shows
any more, which LanLoft removes three days later, nothing is deleted on its own.

To free space:

- Look at the **Storage space** card for the largest files and what uses them. A file marked as unused can go.
- Delete downloads and sponsor logos you no longer need in their own pages.
- Move old backups off the server, and don't keep them in the LanLoft folder.
- Free space on the disk, for example with `docker system prune` for unused images after an update. Check what it
  removes before you confirm.
