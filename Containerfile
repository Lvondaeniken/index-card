# Multi-Stage-Build für index-card.
# Funktioniert identisch mit `podman build` und `docker build`.
# Für den Raspberry Pi (ARM) einfach direkt auf dem Pi bauen -> native better-sqlite3-Binary.

# ---- Stage 1: Build (Frontend + Backend) ----
FROM docker.io/library/node:22-bookworm AS build
WORKDIR /app

# Nur die Manifeste kopieren -> Layer-Caching für npm ci.
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
RUN npm ci

# Quellcode kopieren und bauen.
COPY . .
RUN npm run build

# Dev-Dependencies entfernen -> nur noch Runtime-Abhängigkeiten (inkl. kompilierter
# better-sqlite3-Binary) bleiben in node_modules.
RUN npm prune --omit=dev

# ---- Stage 2: Runtime (schlank) ----
FROM docker.io/library/node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    DATA_DIR=/data
WORKDIR /app

# Nur was zur Laufzeit gebraucht wird.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/frontend/dist ./frontend/dist
COPY --from=build /app/package.json ./package.json

# SQLite-Datei liegt im Volume /data und gehört dem non-root Node-User.
RUN mkdir -p /data && chown -R node:node /data /app
USER node

EXPOSE 3000
VOLUME ["/data"]

# Direkt node starten (kein npm-Wrapper) -> sauberes Signal-Handling im Container.
CMD ["node", "backend/dist/server.js"]
