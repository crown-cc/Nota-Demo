#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm install --frozen-lockfile
pnpm build
out=$(mktemp -d "$HOME/.nota-release.XXXXXX")
pnpm --filter backend deploy --legacy --offline --prod "$out/api"
pnpm exec tsc --noEmit false --rootDir apps/backend/src --outDir "$out/api/dist" --project apps/backend/tsconfig.build.json
pnpm exec tsc packages/shared/index.ts --module commonjs --target es2022 --skipLibCheck --outDir "$out/api/node_modules/shared"
echo '{"main":"index.js"}' > "$out/main.json"; mv "$out/main.json" "$out/api/node_modules/shared/package.json"
cp -R apps/web/dist "$out/web"
test ! -f "$out/api/.env"
if test -d deploy/release; then mv deploy/release "$out/previous"; fi
mv "$out/api" "$out/backend"
mkdir -p deploy/release
mv "$out/backend" deploy/release/api
mv "$out/web" deploy/release/web
