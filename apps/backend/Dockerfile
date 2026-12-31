ARG NODE_VERSION=22.19.0
FROM node:${NODE_VERSION}-slim

ENV NODE_ENV=production
ENV PORT=3000
COPY package.json /app/
COPY yarn.lock /app/
COPY /apps/backend /app/apps/backend
COPY /packages/shared /app/packages/shared
WORKDIR /app
RUN yarn --frozen-lockfile --production

USER node

WORKDIR /app/apps/backend
CMD ["node", "-r", "esbuild-register", "./src/index.ts"]
