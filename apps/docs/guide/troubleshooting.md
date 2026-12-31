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

## The big screen goes to sleep

Over plain `http` the browser can't keep the display awake. Turn off the display's sleep in the operating system or in
the kiosk browser.

## The game servers show "Not checked yet"

LanLoft hasn't reached the server yet, or a poll agent token is set but no agent reports. See
[Game servers](./game-servers).
