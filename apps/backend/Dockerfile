ARG NODE_VERSION=24.13.0
FROM node:${NODE_VERSION}-slim

LABEL org.opencontainers.image.source=https://github.com/MrWook/LanLoft/tree/main/apps/backend
LABEL org.opencontainers.image.description="Backend image for LanLoft"
LABEL org.opencontainers.image.licenses=MIT

ENV NODE_ENV=production
ENV PORT=3000
COPY package.json /app/
COPY yarn.lock /app/
COPY /apps/backend /app/apps/backend
COPY /packages/shared /app/packages/shared
WORKDIR /app
RUN yarn install --frozen-lockfile --no-cache --production  && yarn cache clean

RUN chown -R node:node /app
USER node

WORKDIR /app/apps/backend
CMD ["node", "-r", "esbuild-register", "./src/startServer.ts"]
