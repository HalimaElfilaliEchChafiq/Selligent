# Selligent Infrastructure Guide

## Overview

Selligent is a multi-tenant AI Sales Agent SaaS built as a **Modular Monolith** with:

- **API**: NestJS (port `3001`) — REST, WebSocket (socket.io), BullMQ job queues
- **Web**: Next.js App Router (port `3000`) — standalone output build
- **PostgreSQL + pgvector** — primary database with vector embeddings
- **Redis** — job queue backend (BullMQ) and caching
- **S3/MinIO** — document storage for knowledge base
- **OpenAI** — embeddings and AI completions

---

## Local Development Architecture

```
┌──────────────────── docker-compose.yml ──────────────────────┐
│  postgres:5432   redis:6379   minio:9000   mailpit:1025       │
└──────────────────────────────────────────────────────────────┘

┌──── developer machine ────────────────────────────────────────┐
│  pnpm dev  →  NestJS :3001  +  Next.js :3000 (hot reload)    │
└──────────────────────────────────────────────────────────────┘
```

Start infra only:

```bash
docker compose up -d
pnpm dev
```

---

## Production Docker Architecture

### Dockerfiles

| File                                                                              | Stage description                           |
| --------------------------------------------------------------------------------- | ------------------------------------------- |
| [`infrastructure/docker/api.Dockerfile`](../infrastructure/docker/api.Dockerfile) | `builder` → `deployer` → `runner` (3-stage) |
| [`infrastructure/docker/web.Dockerfile`](../infrastructure/docker/web.Dockerfile) | `builder` → `runner` (2-stage, standalone)  |

### API Build Pipeline

1. **builder** — installs full workspace deps, builds `@selligent/shared` then `@selligent/api` via `nest build`
2. **deployer** — runs `pnpm deploy --prod` to create isolated production bundle (no devDeps)
3. **runner** — copies only the `dist/` and pruned `node_modules/` into `node:20-alpine`; runs as non-root user `nestjs` (UID 1001)

### Web Build Pipeline

1. **builder** — installs from `apps/web/pnpm-lock.yaml` (self-contained workspace), runs `next build` producing `.next/standalone/`
2. **runner** — copies `standalone/`, `.next/static/`, and `public/` into `node:20-alpine`; runs as non-root user `nextjs` (UID 1001)

### Local Production Stack (`docker-compose.prod.yml`)

```
┌─────────────────────────────────────────────────────────────┐
│  nginx:80 (reverse proxy)                                   │
│    /api/*    →  selligent-api:3001                          │
│    /health/* →  selligent-api:3001                          │
│    /*        →  selligent-web:3000                          │
└─────────────────────────────────────────────────────────────┘
```

```bash
# Build images
docker build -f infrastructure/docker/api.Dockerfile -t selligent-api:latest .
docker build -f infrastructure/docker/web.Dockerfile -t selligent-web:latest .

# Start production stack
cp .env.prod.example .env.prod   # fill in secrets
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d
```

---

## Kubernetes Architecture

### Cluster Requirements

| Component  | Requirement                                          |
| ---------- | ---------------------------------------------------- |
| Kubernetes | ≥ 1.28                                               |
| Ingress    | `nginx-ingress-controller`                           |
| TLS        | `cert-manager` with `letsencrypt-prod` ClusterIssuer |
| Kustomize  | ≥ 5.0                                                |

### Namespace Strategy

| Environment | Namespace              |
| ----------- | ---------------------- |
| Staging     | `selligent-staging`    |
| Production  | `selligent-production` |

### Resource Topology

```
namespace: selligent-{staging|production}
│
├── ConfigMap/selligent-config       (non-secret env vars)
├── Secret/selligent-secrets         (DB URL, JWT, API keys)
│
├── Deployment/selligent-api
│   ├── Service/selligent-api :3001  (ClusterIP)
│   └── HPA: 2→10 pods (staging: 1, prod: 3→20)
│
├── Deployment/selligent-web
│   └── Service/selligent-web :3000  (ClusterIP)
│
└── Ingress/selligent-ingress
    ├── /api/*    → selligent-api:3001
    ├── /health/* → selligent-api:3001
    └── /*        → selligent-web:3000
```

### Kustomize Overlays

```
infrastructure/kubernetes/
├── base/              # Base manifests (environment-agnostic)
│   ├── kustomization.yml
│   ├── namespace.yml
│   ├── configmap.yml
│   ├── secrets.yml        ← PLACEHOLDERS — never commit real values
│   ├── api-deployment.yml
│   ├── web-deployment.yml
│   └── ingress.yml
├── staging/
│   └── kustomization.yml  # Overrides: 1 replica, staging domain, staging images
└── production/
    └── kustomization.yml  # Overrides: 3 API + 2 web replicas, prod domain, prod images
```

Apply staging:

```bash
kustomize build infrastructure/kubernetes/staging | kubectl apply -f -
```

Apply production:

```bash
kustomize build infrastructure/kubernetes/production | kubectl apply -f -
```

---

## Staging vs Production

| Property         | Staging                | Production                      |
| ---------------- | ---------------------- | ------------------------------- |
| Namespace        | `selligent-staging`    | `selligent-production`          |
| Domain           | `staging.selligent.io` | `app.selligent.io`              |
| API replicas     | 1                      | 3 (min), 20 (max HPA)           |
| Web replicas     | 1                      | 2                               |
| API CPU limit    | 500m                   | 2000m                           |
| API memory limit | 512Mi                  | 2Gi                             |
| Image tag        | `develop-<sha>`        | `<sha>`                         |
| Deploy trigger   | push to `develop`      | push to `main` + human approval |
| Rollback         | manual                 | automatic on failure            |

---

## Health Checks

The NestJS API exposes two public endpoints (`@Public()` — no auth required):

| Endpoint            | Purpose         | Checks                     |
| ------------------- | --------------- | -------------------------- |
| `GET /health/live`  | Liveness probe  | Process alive (always 200) |
| `GET /health/ready` | Readiness probe | PostgreSQL connectivity    |

Kubernetes probes:

```yaml
livenessProbe:
  httpGet: { path: /health/live, port: 3001 }
  initialDelaySeconds: 15 / periodSeconds: 20

readinessProbe:
  httpGet: { path: /health/ready, port: 3001 }
  initialDelaySeconds: 10 / periodSeconds: 10
```

---

## How Scaling Works

- **HPA** (HorizontalPodAutoscaler) is configured for the API deployment
- Scales on CPU ≥ 70% utilisation or memory ≥ 80%
- Staging: min 1 / max 10 pods
- Production: min 3 / max 20 pods
- `topologySpreadConstraints` ensures pods spread across nodes for HA

The Web deployment scales manually via Kustomize replica patches (no HPA — Next.js standalone is stateless but less CPU-sensitive).

---

## How TLS Works

1. `cert-manager` is installed in the cluster with a `letsencrypt-prod` ClusterIssuer
2. The Ingress annotation `cert-manager.io/cluster-issuer: letsencrypt-prod` triggers automatic certificate provisioning
3. Certificates are stored as Kubernetes Secrets (`selligent-staging-tls`, `selligent-production-tls`)
4. cert-manager auto-renews certificates before expiry

---

## How Docker Images Are Tagged

| Event                    | API tag                    | Web tag    |
| ------------------------ | -------------------------- | ---------- |
| CI (no push)             | `ci-<sha>`                 | `ci-<sha>` |
| Push to `develop`        | `develop-<sha>`, `develop` | same       |
| Push to `main`           | `<sha>`, `latest`          | same       |
| Manual workflow dispatch | `<custom>` or `<sha>`      | same       |

Images are stored in **GitHub Container Registry (GHCR)**:

```
ghcr.io/<github_owner>/selligent-api:<tag>
ghcr.io/<github_owner>/selligent-web:<tag>
```

---

## CI Pipeline Behaviour

File: `.github/workflows/ci.yml`

Triggers: push to `main` or `develop`, PRs targeting `main`

```
lint (API + Web)
  ↓
build (shared → API → Web)
  ↓
docker (build images, no push — validates Dockerfiles)
```

- Fails fast: Docker job only runs if build succeeds
- Uses GitHub Actions layer cache (`type=gha`) for Docker builds
- Concurrent runs for the same branch are cancelled (keeps queues clean)

---

## CD Pipeline Behaviour

### Staging (`cd-staging.yml`)

1. Triggers on push to `develop`
2. Builds and pushes `develop-<sha>` images to GHCR
3. Updates image tags in `infrastructure/kubernetes/staging/kustomization.yml`
4. Applies staging manifests via `kustomize build | kubectl apply`
5. Waits for rollout completion (`kubectl rollout status`)
6. Runs in-cluster health check against `/health/live`

### Production (`cd-production.yml`)

1. Triggers on push to `main` or manual workflow dispatch
2. Requires human approval via **GitHub Environment** `production` (configure in repo Settings → Environments → Add required reviewers)
3. Builds and pushes `<sha>` + `latest` images to GHCR
4. Captures current deployment state before applying (for rollback reference)
5. Updates production Kustomize overlay and applies
6. Waits for rollout; runs readiness health check
7. **Automatically rolls back** both deployments on failure

---

## Required GitHub Secrets

Set in repo Settings → Secrets and Variables → Actions:

| Secret                  | Description                                          |
| ----------------------- | ---------------------------------------------------- |
| `STAGING_KUBECONFIG`    | base64-encoded kubeconfig for the staging cluster    |
| `PRODUCTION_KUBECONFIG` | base64-encoded kubeconfig for the production cluster |

> `GITHUB_TOKEN` is automatically available — used to push images to GHCR.

Encode kubeconfig: `base64 -w 0 ~/.kube/staging-config`

---

## Required Kubernetes Secrets

The `selligent-secrets` Kubernetes Secret must be created in each namespace **before** deploying. The `secrets.yml` file contains **placeholders only** — never commit real values.

**Recommended approach:**

```bash
# Create from an env file (never committed)
kubectl create secret generic selligent-secrets \
  --from-env-file=.env.prod \
  -n selligent-production \
  --dry-run=client -o yaml | kubectl apply -f -
```

| Secret key                 | Description                               |
| -------------------------- | ----------------------------------------- |
| `DATABASE_URL`             | PostgreSQL connection string              |
| `REDIS_URL`                | Redis connection string with password     |
| `JWT_SECRET`               | ≥64 char random string for access tokens  |
| `JWT_REFRESH_SECRET`       | ≥64 char random string for refresh tokens |
| `AWS_ACCESS_KEY_ID`        | AWS / MinIO access key                    |
| `AWS_SECRET_ACCESS_KEY`    | AWS / MinIO secret key                    |
| `S3_BUCKET`                | Bucket name for document storage          |
| `OPENAI_API_KEY`           | OpenAI API key (`sk-...`)                 |
| `HUBSPOT_CLIENT_ID`        | Optional: HubSpot OAuth app client ID     |
| `HUBSPOT_CLIENT_SECRET`    | Optional: HubSpot OAuth app client secret |
| `SALESFORCE_CLIENT_ID`     | Optional: Salesforce OAuth client ID      |
| `SALESFORCE_CLIENT_SECRET` | Optional: Salesforce OAuth client secret  |
| `SMTP_USER`                | Optional: email SMTP username             |
| `SMTP_PASS`                | Optional: email SMTP password             |

---

## External Infrastructure Still Required

| Resource                         | Notes                                                                             |
| -------------------------------- | --------------------------------------------------------------------------------- |
| Kubernetes cluster               | Any provider (EKS, GKE, AKS, DigitalOcean)                                        |
| `nginx-ingress-controller`       | Install: `helm install ingress-nginx ingress-nginx/ingress-nginx`                 |
| `cert-manager`                   | Install: `helm install cert-manager jetstack/cert-manager --set installCRDs=true` |
| `letsencrypt-prod` ClusterIssuer | Create with your email address                                                    |
| PostgreSQL with `pgvector`       | Managed (RDS, Cloud SQL) or self-hosted                                           |
| Redis                            | Managed (ElastiCache, MemoryStore) or self-hosted                                 |
| S3 bucket or MinIO               | For knowledge base document storage                                               |
| DNS records                      | `app.selligent.io` → cluster ingress IP                                           |
| OpenAI account                   | API key for embeddings and completions                                            |
