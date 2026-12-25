# Cutroom for the web: one copy that every computer opens in its browser. docs/ONLINE.md says how to put it there.
FROM node:22-trixie-slim AS build
WORKDIR /app
COPY . .
RUN npm ci --no-audit --no-fund && npm run build

# What the server needs, without the tools that built the page.
FROM node:22-trixie-slim AS parts
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/engine/package.json packages/engine/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev --workspace @cutroom/server --include-workspace-root --no-audit --no-fund

FROM node:22-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=parts /app ./
COPY packages/core packages/core
COPY apps/server apps/server
COPY docker/start.sh docker/start.sh
COPY --from=build /app/apps/web/dist apps/web/dist
ENV NODE_ENV=production CUTROOM_HOSTED=1 CUTROOM_DATA=/data FFMPEG_PATH=/usr/bin/ffmpeg FFPROBE_PATH=/usr/bin/ffprobe
EXPOSE 4317
CMD ["sh", "docker/start.sh"]
