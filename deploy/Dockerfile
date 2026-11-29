# One image for everything on the server: the web app, the sandbox server, the live watcher and ingest jobs.
# Works on ARM (Oracle Ampere A1) and Intel/AMD alike; build it on the server itself with deploy/deploy.sh.
FROM node:22-bookworm-slim

ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

# Install dependencies first so code changes don't redo this slow step.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY apps/ingest/package.json apps/ingest/
COPY packages/db/package.json packages/db/
COPY packages/league/package.json packages/league/
COPY packages/nhl-api/package.json packages/nhl-api/
COPY packages/sandbox/package.json packages/sandbox/
COPY packages/stats/package.json packages/stats/
RUN pnpm install --frozen-lockfile

COPY . .

# Two builds, like on the Mac: .next for the real site, .next-sandbox for the sandbox server.
RUN cd apps/web && pnpm exec next build \
 && NEXT_DIST_DIR=.next-sandbox pnpm exec next build

ENV NODE_ENV=production
CMD ["pnpm", "--filter", "@nhl/web", "start"]
