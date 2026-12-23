# syntax=docker/dockerfile:1.7
#
# The hosted server: one Node process that serves the API, the realtime stream and the built web app, with a
# SQLite database on a volume.
#
#   docker build -t guild .
#   docker run -d --name guild -p 8787:8787 -v guild-data:/data \
#     -e APP_SECRET="$(openssl rand -base64 48)" -e PUBLIC_URL=https://guild.example.com guild
#
# (or "docker compose up -d", see docker-compose.yml). Keep APP_SECRET stable: it encrypts stored API keys.

ARG NODE_VERSION=22

# ---- build: install the two workspaces that make up the server image and build them -----------------------
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /repo
ENV CI=true \
    npm_config_fund=false \
    npm_config_audit=false \
    npm_config_update_notifier=false

# Manifests first, so the dependency layer is rebuilt only when they change. Every workspace's manifest must
# be present for the lockfile to match, but only the server's and the web app's dependencies are installed:
# the desktop and mobile shells (Electron, Capacitor) are not part of this image.
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY apps/desktop/package.json apps/desktop/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
COPY packages/content/package.json packages/content/
RUN --mount=type=cache,target=/root/.npm \
    npm ci --include-workspace-root \
      --workspace @guild/server --workspace @guild/web --workspace @guild/shared --workspace @guild/content

COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/server ./apps/server
COPY apps/web ./apps/web
# Writes apps/web/dist (the web app, including its service worker) and apps/server/dist/server.mjs
# (one file: every dependency is bundled, so the runtime image needs no node_modules).
RUN npm run build

# ---- runtime: Node, one JavaScript file, static files, the lesson library ---------------------------------
FROM node:${NODE_VERSION}-alpine AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    DATA_DIR=/data \
    CONTENT_DIR=/app/content \
    WEB_DIST=/app/web \
    NODE_OPTIONS=--enable-source-maps
WORKDIR /app

COPY --from=build /repo/apps/server/dist ./server
COPY --from=build /repo/apps/web/dist ./web
COPY content/tracks.json ./content/tracks.json
COPY content/curriculum ./content/curriculum
COPY content/lessons ./content/lessons

# The database, the uploaded state and nothing else live in /data; everything under /app is read-only.
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

# The server handles SIGTERM itself: it stops accepting connections, ends open streams, then closes the database.
STOPSIGNAL SIGTERM
CMD ["node", "server/server.mjs"]
