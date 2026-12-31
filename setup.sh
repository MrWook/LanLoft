#!/bin/sh
# Prepares a LanLoft party on Linux or macOS: fetches docker-compose.yml and .env.example into the current folder when
# they are missing, and writes a .env with fresh secrets. Running it again keeps every value that is already set, so
# it never changes the passwords MariaDB was created with.
set -eu

REPOSITORY_URL=https://raw.githubusercontent.com/MrWook/LanLoft/main

for file in docker-compose.yml .env.example; do
  if [ ! -f "$file" ]; then
    echo "Downloading $file"
    curl -fsSL "$REPOSITORY_URL/$file" -o "$file"
  fi
done

if [ ! -f .env ]; then
  cp .env.example .env
fi

# hex, so a secret needs no quoting in the .env
random_hex() {
  od -An -tx1 -N"$1" /dev/urandom | tr -d ' \n'
}

admin_password=$(random_hex 8)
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
address=$( (hostname -I 2>/dev/null || ipconfig getifaddr en0 2>/dev/null || true) | awk '{ print $1 }')
url="http://${address:-<address of this machine>}"
if [ "$port" != 80 ]; then
  url="$url:$port"
fi

echo
echo "The .env is ready. Next:"
echo "  docker compose up -d"
echo "Then open $url and log in as admin with the ADMIN_INITIAL_PASSWORD from .env"
echo "($(sed -n 's/^ADMIN_INITIAL_PASSWORD=//p' .env)). The first login asks for a new password."
