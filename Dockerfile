# syntax=docker/dockerfile:1

# ---- deps: install node_modules with Bun ----
FROM oven/bun:1.4-debian AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# ---- build: compile the Next.js standalone bundle ----
FROM oven/bun:1.4-debian AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN bun run build

# ---- runtime ----
FROM oven/bun:1.4-debian AS runtime

ENV DEBIAN_FRONTEND=noninteractive \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=4183 \
    HOSTNAME=0.0.0.0

# openssh-client: the app launches real test runs over SSH onto the docker
# host (src/server/real-runs.ts). The private key is mounted at runtime, it
# is never baked into the image.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates curl openssh-client tini \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Standalone output bundles only the runtime dependencies it actually needs.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 4183

HEALTHCHECK --interval=30s --timeout=10s --start-period=25s --retries=3 \
  CMD curl -fsS http://127.0.0.1:${PORT:-4183}/api/health || exit 1

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["bun", "server.js"]
