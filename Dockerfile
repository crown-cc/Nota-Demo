FROM node:22-bookworm-slim AS base
WORKDIR /app
RUN npm i -g pnpm@10.15.0
COPY tsconfig.json package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile
COPY apps apps
COPY packages packages
FROM base AS backend
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && mkdir /audio && chown node /audio
USER node
CMD ["node","--import","tsx","apps/backend/src/main.ts"]
FROM base AS build
RUN pnpm build
FROM caddy:2-alpine AS web
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/dist /srv
