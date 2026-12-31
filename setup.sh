#!/bin/sh
# Prepares a LanLoft party on Linux or macOS: fetches docker-compose.yml and .env.example into the current folder when
# they are missing, and writes a .env with fresh secrets. Running it again keeps every value that is already set, so
# it never changes the passwords MariaDB was created with.
set -eu

REPOSITORY_URL=https://raw.githubusercontent.com/MrWook/LanLoft/main
RELEASES_URL=https://api.github.com/repos/MrWook/LanLoft/releases/latest

# the configs inlined in docker-compose.yml need Compose 2.23.1, an older one fails with a cryptic error; only a
# warning, as the .env can be prepared before Docker is installed
compose_version=$(docker compose version --short 2>/dev/null | sed 's/^v//' || true)
if [ -z "$compose_version" ]; then
  echo "Warning: docker compose was not found. Install Docker (with the compose plugin on Linux) before starting."
elif ! echo "$compose_version" | awk -F. '{ exit !($1 > 2 || ($1 == 2 && ($2 > 23 || ($2 == 23 && $3 + 0 >= 1)))) }'; then
  echo "Warning: Docker Compose $compose_version is too old, LanLoft needs 2.23.1 or newer. Update Docker first."
fi

for file in docker-compose.yml .env.example; do
  if [ ! -f "$file" ]; then
    echo "Downloading $file"
    curl -fsSL "$REPOSITORY_URL/$file" -o "$file"
  fi
done

if [ ! -f .env ]; then
  cp .env.example .env
  # a fresh .env runs the newest release instead of latest, so a pull right before the party brings no surprise; an
  # update then sets LANLOFT_VERSION by hand
  release=$(curl -fsSL "$RELEASES_URL" 2>/dev/null | sed -n 's/.*"tag_name": *"v\{0,1\}\([^"]*\)".*/\1/p' | head -n1 || true)
  if [ -n "$release" ]; then
    sed "s/^LANLOFT_VERSION=latest\$/LANLOFT_VERSION=$release/" .env > .env.tmp
    mv .env.tmp .env
  fi
fi

# hex, so a secret needs no quoting in the .env
random_hex() {
  od -An -tx1 -N"$1" /dev/urandom | tr -d ' \n'
}

# the password only holds until the first login changes it, so it is shown only when this run sets it
if grep -qx 'ADMIN_INITIAL_PASSWORD=' .env; then
  admin_password=$(random_hex 8)
else
  admin_password=
fi
# fills in only the secrets that are still empty
awk \
  -v mysql_root_password="$(random_hex 32)" \
  -v mysql_password="$(random_hex 32)" \
  -v jwt_secret="$(random_hex 32)" \
  -v admin_password="$admin_password" '
  $0 == "MYSQL_ROOT_PASSWORD=" { $0 = $0 mysql_root_password }
  $0 == "MYSQL_PASSWORD=" { $0 = $0 mysql_password }
  $0 == "JWT_SECRET=" { $0 = $0 jwt_secret }
  $0 == "ADMIN_INITIAL_PASSWORD=" { $0 = $0 admin_password }
  { print }
' .env > .env.tmp
mv .env.tmp .env
chmod 600 .env

port=$(sed -n 's/^LANLOFT_PORT=//p' .env)
port=${port:-80}
# the address of the interface the default route goes through, as hostname -I may list a docker bridge first
lan_address() {
  ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p'
  interface=$(route -n get default 2>/dev/null | awk '/interface:/ { print $2 }')
  if [ -n "$interface" ]; then
    ipconfig getifaddr "$interface" 2>/dev/null
  fi
  hostname -I 2>/dev/null | awk '{ print $1 }'
  ipconfig getifaddr en0 2>/dev/null
}
address=$(lan_address | grep -m1 . || true)
url="http://${address:-<address of this machine>}"
if [ "$port" != 80 ]; then
  url="$url:$port"
fi

echo
echo "The .env is ready. Next:"
echo "  docker compose up -d --wait"
echo "It returns once the page works, on the first start after a few minutes."
if [ -n "$admin_password" ]; then
  echo "Then open $url and log in as admin with the password $admin_password"
  echo "(ADMIN_INITIAL_PASSWORD in .env). The first login asks for a new one."
else
  echo "Then open $url. The ADMIN_INITIAL_PASSWORD in .env only works until the first login of admin"
  echo "changes it, and only on an empty database."
fi
