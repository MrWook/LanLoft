ARG NODE_VERSION=24.21.0
FROM node:${NODE_VERSION}-slim

LABEL org.opencontainers.image.source=https://github.com/MrWook/LanLoft/tree/main/apps/backend
LABEL org.opencontainers.image.description="Backend image for LanLoft"
LABEL org.opencontainers.image.licenses=MIT

ENV NODE_ENV=production
ENV APP_PORT=3000
# the release version, passed by the release workflow
ARG LANLOFT_VERSION=dev
ENV APP_VERSION=$LANLOFT_VERSION
# the uploads, apart from the assets in src/public, see docker-compose.yml for the volume
ENV APP_UPLOAD_DIR=/data/uploads
# mariadb-dump for the database export under Admin → Settings
RUN apt-get update && apt-get install -y --no-install-recommends mariadb-client && rm -rf /var/lib/apt/lists/*
COPY package.json /app/
COPY yarn.lock /app/
COPY /apps/backend /app/apps/backend
COPY /packages/shared /app/packages/shared
WORKDIR /app
RUN yarn install --frozen-lockfile --no-cache --production  && yarn cache clean

# a new volume takes over the owner of the folder it is mounted to; /data/lan-server holds the lan-server's data, which
# its image writes as uid 1000 too, whichever container creates the volume
RUN mkdir -p /data/uploads /data/lan-server && chown -R node:node /app /data/uploads /data/lan-server
USER node

WORKDIR /app/apps/backend
CMD ["node", "-r", "esbuild-register", "./src/startServer.ts"]
