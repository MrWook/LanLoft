#!/bin/sh
# Prepares a LanLoft party on Linux or macOS: fetches docker-compose.yml and .env.example of the newest release into the
# current folder when they are missing, and writes a .env with fresh secrets. Running it again keeps every value that is already set, so
# it never changes the passwords MariaDB was created with.
#   sh setup.sh                    prepares the .env
#   sh setup.sh update [version]   backs up, then switches to the newest release or the given version, with its
#                                  docker-compose.yml
#   sh setup.sh backup             writes lanloft-backup-<date>.tar.gz of the database and the uploads
#   sh setup.sh restore <file>     replaces the database and the uploads with the ones of a backup
set -eu

REPOSITORY_URL=https://raw.githubusercontent.com/MrWook/LanLoft
RELEASES_URL=https://api.github.com/repos/MrWook/LanLoft/releases/latest

usage() {
  echo "Usage: sh setup.sh [update [version] | backup | restore <file>]"
}

setup() {
  # the configs inlined in docker-compose.yml need Compose 2.23.1, an older one fails with a cryptic error; only a
  # warning, as the .env can be prepared before Docker is installed
  compose_version=$(docker compose version --short 2>/dev/null | sed 's/^v//' || true)
  if [ -z "$compose_version" ]; then
    echo "Warning: docker compose was not found. Install Docker (with the compose plugin on Linux) before starting."
  elif ! echo "$compose_version" | awk -F. '{ exit !($1 > 2 || ($1 == 2 && ($2 > 23 || ($2 == 23 && $3 + 0 >= 1)))) }'; then
    echo "Warning: Docker Compose $compose_version is too old, LanLoft needs 2.23.1 or newer. Update Docker first."
  fi

  # the files come from the tag of the newest release, as main may already expect more than the images of that release
  # bring; without a release (no internet, or none yet) they come from main
  release=$(curl -fsSL "$RELEASES_URL" 2>/dev/null | sed -n 's/.*"tag_name": *"v\{0,1\}\([^"]*\)".*/\1/p' | head -n1 || true)
  for file in docker-compose.yml .env.example; do
    if [ ! -f "$file" ]; then
      echo "Downloading $file"
      if [ -z "$release" ] || ! curl -fsSL "$REPOSITORY_URL/v$release/$file" -o "$file"; then
        curl -fsSL "$REPOSITORY_URL/main/$file" -o "$file"
      fi
    fi
  done

  if [ ! -f .env ]; then
    cp .env.example .env
    # a fresh .env runs the newest release instead of latest, so a pull right before the party brings no surprise; an
    # update then switches it with `setup.sh update`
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
}

# the backend must run, as the backup works through it
require_backend() {
  if [ -z "$(docker compose ps --status running -q backend)" ]; then
    echo "The backend is not running. Start LanLoft first with: docker compose up -d --wait"
    exit 1
  fi
}

# asks for a typed yes, so a stray Enter does not replace the data of a party
confirm() {
  printf '%s Type yes to continue: ' "$1"
  answer=
  read -r answer || true
  if [ "$answer" != yes ]; then
    echo "Cancelled."
    exit 1
  fi
}

# writes the backup into the current folder and sets backup_file; the name is UTC, as in the admin area
backup_data() {
  backup_name="lanloft-backup-$(date -u +%Y-%m-%d-%H%M)"
  backup_file="$backup_name.tar.gz"
  # a second backup within the same minute gets a number instead of replacing the first
  backup_number=2
  while [ -e "$backup_file" ]; do
    backup_file="$backup_name-$backup_number.tar.gz"
    backup_number=$((backup_number + 1))
  done
  docker compose exec -T backend node -r esbuild-register src/cli/createBackup.ts /tmp/lanloft-backup.tar.gz
  docker compose cp backend:/tmp/lanloft-backup.tar.gz "./$backup_file"
  docker compose exec -T backend rm -f /tmp/lanloft-backup.tar.gz
}

backup() {
  require_backend
  backup_data
  echo "Backup written to $backup_file"
}

restore() {
  file=${1:-}
  if [ -z "$file" ]; then
    usage
    exit 1
  fi
  if [ ! -f "$file" ]; then
    echo "The file $file does not exist."
    exit 1
  fi
  confirm "This replaces the database and the uploads with the ones of $file."
  # the backend stops for the restore, so no request writes into the tables the import drops and no session of before
  # outlives it, and the restore runs in a container of its own, so it also works while a backend that stopped on a
  # half-restored database keeps restarting
  restorer=
  is_data_at_risk=0
  # a failure before the CLI starts (a full disk, a path Docker cannot read) replaced nothing, so the trap starts the
  # backend again; once the CLI runs it decides, see below
  restore_cleanup() {
    if [ -n "$restorer" ]; then
      docker rm -f "$restorer" > /dev/null 2>&1 || true
    fi
    if [ "$is_data_at_risk" -eq 0 ]; then
      echo "The restore could not start. Nothing was replaced, starting LanLoft again."
      docker compose up -d --wait || echo "LanLoft did not start, try: docker compose up -d --wait"
    fi
  }
  trap restore_cleanup EXIT
  docker compose stop backend
  restorer=$(docker compose run -d backend sleep infinity)
  # docker cp reads a relative path with a colon as container:path
  case $file in
    /*) source_file=$file ;;
    *) source_file="./$file" ;;
  esac
  docker cp "$source_file" "$restorer:/tmp/lanloft-restore.tar.gz"
  # docker cp leaves the copy to root, with the mode of the file
  docker exec -u root "$restorer" chmod 644 /tmp/lanloft-restore.tar.gz
  # the CLI names the reason when it refuses the backup, nothing was replaced then. Exit code 3 means it stopped after
  # it dropped the tables, which only a new restore of the same file repairs
  restore_exit_code=0
  is_data_at_risk=1
  docker exec "$restorer" node -r esbuild-register src/cli/restoreBackup.ts /tmp/lanloft-restore.tar.gz || restore_exit_code=$?
  docker rm -f "$restorer" > /dev/null
  trap - EXIT
  if [ "$restore_exit_code" -eq 3 ]; then
    # the backend stays stopped, it would only start on the half-restored database
    echo "The restore stopped halfway, see the message above. Run it again with the same file: sh setup.sh restore $file"
    exit 1
  fi
  docker compose up -d --wait
  if [ "$restore_exit_code" -ne 0 ]; then
    echo "The restore failed, see the message above. Nothing was replaced."
    exit 1
  fi
  echo "The backup is restored."
}

update() {
  version=${1:-}
  if [ -z "$version" ]; then
    version=$(curl -fsSL "$RELEASES_URL" 2>/dev/null | sed -n 's/.*"tag_name": *"v\{0,1\}\([^"]*\)".*/\1/p' | head -n1 || true)
    if [ -z "$version" ]; then
      echo "Could not read the newest release from GitHub. Name the version: sh setup.sh update <version>"
      exit 1
    fi
  fi
  version=${version#v}
  # the version goes into a sed expression and the .env, so it may only be a release number or latest
  # grep tests each line on its own, so a version of two lines is refused before
  if [ "$(printf '%s\n' "$version" | wc -l)" -ne 1 ] \
    || ! printf '%s\n' "$version" | grep -Eq '^(latest|[0-9]+(\.[0-9]+)*(-[0-9A-Za-z.-]+)?)$'; then
    echo "$version is no version. Name a release like 1.4.0 or latest: sh setup.sh update <version>"
    exit 1
  fi
  if [ ! -f .env ]; then
    echo "There is no .env here. Run sh setup.sh first."
    exit 1
  fi
  if [ -n "$(docker compose ps --status running -q backend)" ]; then
    backup_data
    echo "Backup written to $backup_file"
  else
    echo "Warning: the backend is not running, so there is no backup of the data before the update."
    confirm "Update without a backup?"
  fi
  # the compose file of the release, as a new version may need services, volumes or settings of it; latest has no tag,
  # so it takes main's. Fetched before anything changes, so a refusal leaves LanLoft as it is
  if [ "$version" = latest ]; then
    compose_ref=main
  else
    compose_ref="v$version"
  fi
  if ! curl -fsSL "$REPOSITORY_URL/$compose_ref/docker-compose.yml" -o docker-compose.yml.new; then
    rm -f docker-compose.yml.new
    echo "The docker-compose.yml of $version could not be downloaded. Check the version and the internet connection."
    exit 1
  fi
  cp -p .env .env.before-update
  cp -p docker-compose.yml docker-compose.yml.before-update
  mv docker-compose.yml.new docker-compose.yml
  if grep -q '^LANLOFT_VERSION=' .env; then
    sed "s/^LANLOFT_VERSION=.*\$/LANLOFT_VERSION=$version/" .env > .env.tmp
    mv .env.tmp .env
  else
    echo "LANLOFT_VERSION=$version" >> .env
  fi
  chmod 600 .env
  # a failed pull leaves the running images as they were, so the .env and the compose file go back to their version
  if ! docker compose pull; then
    mv .env.before-update .env
    mv docker-compose.yml.before-update docker-compose.yml
    echo "The images of $version could not be downloaded. LanLoft stays on the version it runs."
    exit 1
  fi
  rm -f .env.before-update
  # the new compose file replaced the old one, edits included, so the old one stays for the organizer to look at
  mv docker-compose.yml.before-update docker-compose.yml.old
  echo "The previous docker-compose.yml is kept as docker-compose.yml.old. Carry over edits you made to it, e.g. the network range."
  docker compose up -d --wait
  echo "LanLoft now runs version $(docker compose exec -T backend printenv APP_VERSION)"
}

case "${1:-}" in
  '') setup ;;
  update) update "${2:-}" ;;
  backup) backup ;;
  restore) restore "${2:-}" ;;
  *) usage; exit 1 ;;
esac
