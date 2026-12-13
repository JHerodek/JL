# Imagem do servidor do LJ. O contexto de build é a raiz do repositório
# (ver deploy/docker-compose.yml). Só instala os workspaces de que o servidor precisa,
# sem o app Expo, para caber na máquina de ~1 GB.

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
RUN npm ci --include-workspace-root --workspace @lj/shared --workspace @lj/server
COPY packages/shared packages/shared
COPY apps/server apps/server
RUN npm run build -w @lj/shared && npm run build -w @lj/server

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATABASE_PATH=/data/lj.db \
    MEDIA_DIR=/data/media
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
RUN npm ci --omit=dev --workspace @lj/shared --workspace @lj/server \
    && npm cache clean --force
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/server/dist apps/server/dist
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "apps/server/dist/server.js"]
