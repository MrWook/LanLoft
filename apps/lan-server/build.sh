#!/usr/bin/env sh
# Builds the lan-server image for linux/amd64 and linux/arm64 and pushes it to the repository's registry as
# :<build of the zips> and :latest, the tag docker-compose.yml runs by default. See README.md for where the zips come
# from.
#
#   unzip lan-server-linux-amd64.zip -d apps/lan-server/vendor/linux-amd64
#   unzip lan-server-linux-arm64.zip -d apps/lan-server/vendor/linux-arm64
#   echo <token with write:packages> | docker login ghcr.io -u <github user> --password-stdin
#   apps/lan-server/build.sh
set -eu

image=ghcr.io/mrwook/lanloft-lan-server
cd "$(dirname "$0")"

for arch in amd64 arm64; do
  if [ ! -x "vendor/linux-$arch/lan-server" ]; then
    echo "vendor/linux-$arch/lan-server is missing, unzip lan-server-linux-$arch.zip there" >&2
    exit 1
  fi
done

# Both zips of one release carry the same build time, so a mixed pair would push two versions under one tag
build=$(cat vendor/linux-amd64/build.txt)
if [ "$build" != "$(cat vendor/linux-arm64/build.txt)" ]; then
  echo "the amd64 and arm64 zips are of different builds, unzip the zips of one release" >&2
  exit 1
fi
# 2026-09-18T23:53:53Z becomes 20260918-235353, as a tag allows no colon
tag=$(echo "$build" | tr -d -- '-:Z' | tr T -)

# The docker driver of Docker Desktop's default builder builds only one platform without the containerd image store,
# so both platforms go through a docker-container builder of our own, created on the first run
builder=lanloft-multiarch
if ! docker buildx inspect "$builder" >/dev/null 2>&1; then
  docker buildx create --name "$builder" --driver docker-container >/dev/null
fi

# A package pushed with a personal token is linked to the repository only by its source, which GitHub reads from the
# index of a multi-platform image; the LABEL of the Dockerfile lands in the image of each platform only
docker buildx build --builder "$builder" --platform linux/amd64,linux/arm64 \
  --annotation "index:org.opencontainers.image.source=https://github.com/MrWook/LanLoft" \
  --annotation "index:org.opencontainers.image.description=The ETI lan-server for a LanLoft setup" \
  --tag "$image:$tag" --tag "$image:latest" --push .
echo "pushed $image:$tag and $image:latest"
