# =============================================================================
# api.Dockerfile — NestJS API multi-stage production build
# Build context: monorepo root (c:\Users\Halima\Desktop\Selligent)
# Run: docker build -f infrastructure/docker/api.Dockerfile -t selligent-api:latest .
# =============================================================================

# ── Stage 1: Install all deps + build ────────────────────────────────────────
FROM node:20-alpine AS builder

# Install corepack and activate pnpm (version pinned in package.json engines)
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy workspace manifests first — changes here bust the install layer
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./

# Copy all package manifests so pnpm can resolve the workspace graph
COPY apps/api/package.json ./apps/api/
COPY packages/shared/package.json ./packages/shared/
COPY packages/widget/package.json ./packages/widget/

# Install all workspace deps (including devDependencies needed for build)
RUN pnpm install --frozen-lockfile

# Copy shared package source and build it (API may import types from it)
COPY packages/shared/ ./packages/shared/
RUN pnpm --filter @selligent/shared build

# Copy API source and build
COPY apps/api/ ./apps/api/
RUN pnpm --filter @selligent/api build

# ── Stage 2: Deploy — production deps only, no devDependencies ───────────────
FROM node:20-alpine AS deployer

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app
COPY --from=builder /app ./

# Prune workspace to production deps for the API only
RUN pnpm --filter @selligent/api deploy --prod /app/deploy


# ── Stage 3: Minimal runtime image ───────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001

# Create a non-root user for security
RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nestjs

# Copy the pruned production deployment from Stage 2
COPY --from=deployer --chown=nestjs:nodejs /app/deploy ./

# pnpm deploy copies the built dist but in case it misses it, copy explicitly
COPY --from=builder --chown=nestjs:nodejs /app/apps/api/dist ./dist

USER nestjs

EXPOSE 3001

# Tini for proper signal handling (graceful shutdown of NestJS)
# node --enable-source-maps for better stack traces in production
CMD ["node", "--enable-source-maps", "dist/main.js"]
