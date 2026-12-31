ARG NODE_VERSION=24.13.0
FROM node:${NODE_VERSION}-slim

ENV NODE_ENV=production
ENV PORT=2999
ENV HOST=0.0.0.0
EXPOSE ${PORT}

COPY /apps/frontend/.output /app/
WORKDIR /app

USER node

CMD ["node", "server/index.mjs"]