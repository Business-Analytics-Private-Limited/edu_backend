
# One image for the whole backend (ADR-0040): every service and the gateway are built together,
# and APP says which one a container runs, e.g. APP=students. See docker-compose.yml.
FROM node:24-slim AS build

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY scripts ./scripts
COPY apps ./apps
COPY libs ./libs
COPY nest-cli.json tsconfig.json tsconfig.build.json ./

# npm ci also generates every service's Prisma client (postinstall).
# Dev tools stay: the "migrate" container uses the Prisma CLI and tsx.
RUN npm ci && npm run build

FROM node:24-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./

# Migrations and seeds, for the "migrate" container.
COPY --from=build /app/apps ./apps
COPY --from=build /app/scripts ./scripts
COPY infra/database ./infra/database

# The gateway's API playground (/api/playground).
COPY docs/api/playground* ./docs/api/

# The Files service keeps uploads here (STORAGE_DIR). Made now and given to "node", so a Docker
# volume mounted on it starts writable for the app's user.
RUN mkdir -p /data/storage && chown node:node /data/storage

USER node

CMD ["sh", "-c", "node dist/apps/${APP}/src/main.js"]
