# =============================================================================
# web.Dockerfile — Next.js frontend multi-stage production build
# Build context: monorepo root (c:\Users\Halima\Desktop\Selligent)
# Run: docker build -f infrastructure/docker/web.Dockerfile -t selligent-web:latest .
#
# Key: apps/web has its OWN pnpm-lock.yaml and pnpm-workspace.yaml.
# We copy the web directory into a flat /app workspace and build from there.
# =============================================================================

# ── Stage 1: Install deps + build ─────────────────────────────────────────────
FROM node:20-alpine AS builder

RUN corepack enable && corepack prepare pnpm@9.x --activate

WORKDIR /app

# Copy the web app's own lockfile and workspace manifests
# (apps/web is a self-contained pnpm workspace)
COPY apps/web/pnpm-lock.yaml apps/web/package.json ./

# Install production + dev dependencies using the web's own lockfile
RUN pnpm install --frozen-lockfile

# Copy the rest of the web source
COPY apps/web/ ./

# Delete the broken pnpm-workspace.yaml if it was copied over
RUN rm -f pnpm-workspace.yaml

# Disable Next.js telemetry during build
ENV NEXT_TELEMETRY_DISABLED=1

# Build Next.js — produces .next/standalone due to output:'standalone' in next.config.ts
RUN pnpm build


# ── Stage 2: Minimal runtime image ────────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV NEXT_TELEMETRY_DISABLED=1

# Create a non-root user
RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nextjs

# Pre-create the Next.js cache dir with correct ownership
RUN mkdir -p .next && chown nextjs:nodejs .next

# Copy Next.js standalone server (includes its own node_modules subset)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./

# Copy static assets (CSS, JS chunks) — must be at .next/static
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Copy public assets (favicon, images, etc.)
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs

EXPOSE 3000

# Next.js standalone server entrypoint
CMD ["node", "server.js"]
