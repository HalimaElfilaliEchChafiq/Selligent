# Selligent Deployment Guide

## Prerequisites

| Tool              | Version | Purpose                |
| ----------------- | ------- | ---------------------- |
| Node.js           | 20+     | JavaScript runtime     |
| pnpm              | 9+      | Package manager        |
| Docker Desktop    | Latest  | Local infrastructure   |
| PostgreSQL client | 16+     | `psql`, `pg_dump`      |
| kubectl           | Latest  | Kubernetes deployments |

---

## Local Development

### 1. Clone repository

```bash
git clone https://github.com/HalimaElfilaliEchChafiq/Selligent.git
cd Selligent
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Configure environment

```bash
cp .env.example .env
```

Edit `.env` — minimum required values:

```env
JWT_ACCESS_SECRET=<generate with: openssl rand -hex 64>
JWT_REFRESH_SECRET=<generate with: openssl rand -hex 64>
ENCRYPTION_KEY=<generate with: openssl rand -hex 32>
OPENAI_API_KEY=sk-...
```

Everything else has sensible defaults for the Docker services.

### 4. Start infrastructure

```bash
docker compose up -d
```

This starts:

- **PostgreSQL 16 + pgvector** on `:5432`
- **Redis** on `:6379`
- **MinIO** (S3-compatible) on `:9000` (console: `:9001`)
- **Mailpit** (SMTP dev server) on `:1025` (UI: `:8025`)

### 5. Enable pgvector extension

```bash
docker exec selligent-postgres psql -U selligent -d selligent_dev \
  -c "CREATE EXTENSION IF NOT EXISTS vector;"
```

### 6. Run database migrations

```bash
cd apps/api
pnpm migration:run
```

### 7. Start the API

```bash
# From repo root:
pnpm --filter @selligent/api dev
# or directly:
cd apps/api && pnpm dev
```

API: http://localhost:3001  
Swagger: http://localhost:3001/api/docs

### 8. Start the frontend

```bash
cd apps/web
pnpm dev
```

Frontend: http://localhost:3000

### Common Local Commands

```bash
# Generate a new TypeORM migration
cd apps/api
pnpm migration:generate src/database/migrations/MyMigration

# Run pending migrations
pnpm migration:run

# Revert last migration
pnpm migration:revert

# Build API
pnpm build

# Lint
pnpm lint
```

---

## Docker Build

### Build images

```bash
# API image
docker build \
  -f infrastructure/docker/api.Dockerfile \
  -t selligent-api:latest \
  .

# Web image
docker build \
  -f infrastructure/docker/web.Dockerfile \
  -t selligent-web:latest \
  .
```

### Run with Docker Compose (production stack)

```bash
cp .env.example .env.prod
# Edit .env.prod with real secrets and production values
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d
```

The production Docker Compose stack includes:

- API container
- Web container
- Nginx reverse proxy (`:80`, `:443`)
- PostgreSQL
- Redis
- MinIO

---

## Environment Variables Reference

### Required in all environments

| Variable             | Description                                   |
| -------------------- | --------------------------------------------- |
| `NODE_ENV`           | `development` / `production`                  |
| `DATABASE_HOST`      | PostgreSQL host                               |
| `DATABASE_PORT`      | PostgreSQL port (default: 5432)               |
| `DATABASE_USERNAME`  | PostgreSQL user                               |
| `DATABASE_PASSWORD`  | PostgreSQL password                           |
| `DATABASE_NAME`      | Database name                                 |
| `REDIS_HOST`         | Redis host                                    |
| `REDIS_PORT`         | Redis port (default: 6379)                    |
| `REDIS_PASSWORD`     | Redis password                                |
| `JWT_ACCESS_SECRET`  | Access token signing secret (min 32 chars)    |
| `JWT_REFRESH_SECRET` | Refresh token signing secret (min 32 chars)   |
| `ENCRYPTION_KEY`     | CRM OAuth token encryption key (min 32 chars) |
| `S3_ENDPOINT`        | S3/MinIO endpoint URL                         |
| `S3_ACCESS_KEY`      | S3 access key                                 |
| `S3_SECRET_KEY`      | S3 secret key                                 |
| `S3_BUCKET_NAME`     | S3 bucket name                                |

### Optional but recommended

| Variable                  | Description                             |
| ------------------------- | --------------------------------------- |
| `OPENAI_API_KEY`          | Required for AI features and embeddings |
| `SENTRY_DSN`              | Error tracking (disabled if absent)     |
| `STRIPE_SECRET_KEY`       | Required for billing features           |
| `SMTP_HOST` / `SMTP_PORT` | Email delivery                          |

See `.env.example` for the complete list with all variables.

---

## Database Migrations

### Run on first deploy (or after code update)

```bash
cd apps/api && pnpm migration:run
```

### Kubernetes (run as a Job before rolling update)

The CI/CD pipelines in `.github/workflows/cd-production.yml` include a migration step that runs before updating the Deployment rollout.

### Manual migration from CLI

```bash
# Against a remote database (set env vars first):
DATABASE_HOST=prod-db.example.com \
DATABASE_PASSWORD=... \
cd apps/api && pnpm migration:run
```

---

## Staging Deployment

Staging is deployed automatically on push to `main` via GitHub Actions.

**Pipeline:** `.github/workflows/cd-staging.yml`

1. Build API + web Docker images
2. Push to GitHub Container Registry (GHCR)
3. Update Kubernetes manifests with new image tag
4. Apply Kustomize overlay: `infrastructure/kubernetes/overlays/staging`
5. Run database migration Job
6. Wait for Deployment rollout

**Staging namespace:** `selligent-staging`

---

## Production Deployment

Production deployment requires **manual approval** in GitHub Actions.

**Pipeline:** `.github/workflows/cd-production.yml`

1. Same build pipeline as staging
2. Manual approval gate in GitHub Actions environment: `production`
3. Apply Kustomize overlay: `infrastructure/kubernetes/overlays/production`
4. Blue-green rollout (Kubernetes `RollingUpdate` strategy)

**Production namespace:** `selligent-production`

---

## Kubernetes Configuration

### Directory structure

```
infrastructure/kubernetes/
├── base/               # Shared K8s manifests
│   ├── api-deployment.yml
│   ├── web-deployment.yml
│   ├── api-service.yml
│   ├── ingress.yml
│   └── kustomization.yml
└── overlays/
    ├── staging/        # Staging-specific patches
    └── production/     # Production-specific patches
```

### Secrets management

Kubernetes Secrets are created from environment variables — never committed to Git:

```bash
kubectl create secret generic selligent-api-secrets \
  --namespace=selligent-production \
  --from-literal=DATABASE_PASSWORD="..." \
  --from-literal=JWT_ACCESS_SECRET="..." \
  --from-literal=JWT_REFRESH_SECRET="..." \
  --from-literal=ENCRYPTION_KEY="..." \
  --from-literal=OPENAI_API_KEY="..." \
  --from-literal=SENTRY_DSN="..."
```

### Apply manifests

```bash
kubectl apply -k infrastructure/kubernetes/overlays/production
```

---

## Infrastructure Services

### PostgreSQL

- Version: 16 with `pgvector` extension
- Required extension: `CREATE EXTENSION IF NOT EXISTS vector;`
- Managed options: AWS RDS, Google CloudSQL, Supabase

### Redis

- Used for: BullMQ queues, analytics caching, session storage
- Managed options: AWS ElastiCache, Redis Cloud, Upstash

### Object Storage

- Compatible with AWS S3 API
- Local dev: MinIO (`docker compose up`)
- Production: AWS S3, Google Cloud Storage, Cloudflare R2

### TLS / HTTPS

- Managed via Nginx + Certbot in the Docker Compose production stack
- Kubernetes: configure via Ingress annotations + cert-manager

---

## Database Backup and Restore

### Backup

```bash
# Automated nightly backup (reads from environment):
bash infrastructure/scripts/backup-db.sh

# Custom output directory:
bash infrastructure/scripts/backup-db.sh /mnt/backups
```

Backups are stored as: `selligent_<dbname>_<timestamp>.sql.gz`  
Files older than 30 days are automatically pruned.

### Restore

```bash
bash infrastructure/scripts/restore-db.sh \
  /var/backups/selligent/selligent_selligent_prod_20260823_020000.sql.gz
```

> ⚠️ The restore script drops and recreates the database. Confirm the database name at the prompt.

---

## Rollback

### Kubernetes rollback

```bash
# Rollback API deployment
kubectl rollout undo deployment/selligent-api \
  --namespace=selligent-production

# Check rollout status
kubectl rollout status deployment/selligent-api \
  --namespace=selligent-production
```

### Database rollback

```bash
# Revert last migration
cd apps/api && pnpm migration:revert
```

> Only revert if the new migration is the cause of the issue. Data modified during the migrated period is not automatically restored.
