ARG NODE_VERSION=24.13.0
FROM node:${NODE_VERSION}-slim

LABEL org.opencontainers.image.source=https://github.com/MrWook/LanLoft/tree/main/apps/frontend
LABEL org.opencontainers.image.description="Frontend image for LanLoft"
LABEL org.opencontainers.image.licenses=MIT

ENV NODE_ENV=production
ENV PORT=2999
ENV HOST=0.0.0.0
EXPOSE ${PORT}

COPY /apps/frontend/.output /app/
WORKDIR /app

RUN chown -R node:node /app
USER node

CMD ["node", "server/index.mjs"]