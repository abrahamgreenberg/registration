---
name: deploy-to-vps
description: Prepare any repo to deploy onto the user's private Docker Swarm VPS (Traefik + CrowdSec + SSO + private registry). Use when asked to dockerize a project, add CI that builds/pushes images to the registry, write a Swarm stack.yml with Traefik labels, put an app behind CrowdSec or SSO login, or set up releases/rollback for a project that will run on the VPS.
---

# Deploy a project to the VPS platform

The platform lives in the `abrahamgreenberg/VPS` repo (`~/repos/vps`; its README and `docs/` are the source of truth). Summary of how it works:

- Single-node **Docker Swarm**. **Traefik** discovers services from **Swarm deploy labels** and handles TLS (Let's Encrypt). No server-side config is needed per app: the labels in `stack.yml` are the whole integration.
- Images are **built by GitHub Actions** and pushed to the private registry `registry.abrahamgreenberg.co.uk` (Zot). Nothing is built on the VPS.
- Deploy = paste/update the project's `stack.yml` in **Portainer** (or `docker stack deploy --with-registry-auth`), setting `<APP>_TAG` to a dated release tag. Rollback = set the previous tag.
- Shared **external overlay networks**: `proxy-network` (anything Traefik routes to), `database-network` (Postgres), `monitoring-network` (OTLP to Alloy at `http://alloy:4318`). Join only what the app needs.
- Domain `abrahamgreenberg.co.uk`; a wildcard A record covers new subdomains. (Wildcard trap: a host that has its own TXT record needs an explicit A record.)

## Workflow

1. **Inspect the repo**: languages, services (web, api, worker, db migrations), ports, env vars/secrets, existing Dockerfiles/compose files, whether the frontend bakes in build-time URLs (Vite etc).
2. **Ask only what you can't infer**: app name, subdomain, which gate (public / SSO), whether it needs Postgres, whether it needs telemetry. Defaults: name = repo name, host = `<name>.abrahamgreenberg.co.uk`, public + CrowdSec.
3. Produce the files below, one per service/image. Then print the **one-time setup checklist** (GitHub + VPS steps the user must run themselves; you cannot).
4. Do not run anything against the VPS, create real secrets, or push. Give commands for the user.

## 1. Dockerfile (per image)

- Multi-stage; pin base image tags (`node:20-alpine`, never `latest`). Dependabot keeps them fresh.
- Run as **non-root** (e.g. `nginxinc/nginx-unprivileged` on 8080, or `USER node`). Listen on a port > 1024.
- `HEALTHCHECK` on every long-running image (Swarm uses it for `start-first` rollouts and rollback).
- Cache mounts for package managers (`RUN --mount=type=cache,target=/root/.npm npm ci`).
- Add a `.dockerignore`: `node_modules`, build output, `.git`, `.env*`, `Dockerfile`, `.dockerignore`, `stack.yml`, `README.md`.
- Build-time-only values (e.g. `VITE_API_URL`) become `ARG`s passed from GitHub repo **variables**, never secrets. Prefer same-origin path routing (`/api` on the same host) so no CORS and no baked URL.
- Apps that need DB migrations: a `migrate` target in the same Dockerfile (`--target migrate`), built as a second image and run manually before a backend deploy.

## 2. `stack.yml` (Swarm)

Template for a public app (adapt names, port, memory). Image tag comes from an env var so Portainer can pin releases.

```yaml
# <app>: deployed from the private registry. Portainer -> Stacks -> Add stack; env var APP_TAG (defaults to latest).
# Registry must be added in Portainer -> Registries (user: deployer).
# CLI: docker stack deploy --with-registry-auth -c stack.yml <app>
services:
  web:
    image: registry.abrahamgreenberg.co.uk/apps/<app>:${APP_TAG:-latest}
    networks:
      - proxy-network
      # - database-network     # only if it talks to Postgres
      # - monitoring-network   # only if it exports OTLP
    # environment: { LOG_LEVEL: info }
    # secrets: [<app>_database_url]   # see "Secrets"
    deploy:
      mode: replicated
      replicas: 1
      resources:
        limits:
          memory: 128M          # always set a limit; the VPS is small
      restart_policy:
        condition: on-failure
      update_config:
        parallelism: 1
        order: start-first       # new task healthy before old one stops
        failure_action: rollback
      rollback_config:
        order: stop-first
      labels:
        - "traefik.enable=true"
        - "traefik.http.routers.<app>.rule=Host(`<app>.abrahamgreenberg.co.uk`)"
        - "traefik.http.routers.<app>.entrypoints=websecure"
        - "traefik.http.routers.<app>.tls=true"
        - "traefik.http.routers.<app>.tls.certresolver=letsencrypt"
        - "traefik.http.routers.<app>.middlewares=crowdsec-bouncer@swarm"   # public. Admin/private: sso@swarm
        - "traefik.http.services.<app>.loadbalancer.server.port=8080"

networks:
  proxy-network:
    external: true
```

Rules that bite:
- **Labels go under `deploy.labels`**, not top-level `labels` (Swarm provider reads service labels).
- Router and service names must be **unique across the whole Swarm** (prefix with the app name).
- `loadbalancer.server.port` is the container's port, required in Swarm.
- No `ports:` publishing for apps; Traefik is the only entrypoint.
- Multi-service on one host (SPA + API): backend router `Host(...) && PathPrefix(`/api`)` with `priority=10`, frontend `Host(...)` with `priority=1`.
- Compose `$` in shell snippets must be `$$`.
- Don't use `build:` in stack files; Swarm ignores it. Image comes from the registry.
- Pin production to a **dated tag**; `latest` is the development tag.

### Gates (middlewares)

| Want | `middlewares` label |
| --- | --- |
| Public site/API | `crowdsec-bouncer@swarm` (**always** include; blocks abusive IPs) |
| Private/admin UI (GitHub login, one allowed email) | `sso@swarm` (it already chains CrowdSec -> oauth2-proxy). Do not add crowdsec separately |
| Machine endpoint (e.g. OTLP) | `crowdsec-bouncer@swarm,alloy-auth@swarm` style basic auth; the middleware must already exist on the platform |
| Webhook | own router with CrowdSec only; the unguessable token is the credential |

SSO needs no per-app setup: add `sso@swarm`, and make sure `auth.abrahamgreenberg.co.uk` is deployed. If an app has its own login, still keep CrowdSec in front.

### Secrets

Never commit `.env` with real values and never put secrets in `environment:`. Use Swarm secrets:

```yaml
secrets:
  <app>_database_url:
    external: true
```
and mount them on the service (`secrets: [<app>_database_url]`). Files appear at `/run/secrets/<name>`. If the app only reads env vars, wrap the command:
```yaml
entrypoint: ["/bin/sh", "-c"]
command:
  - |
    export DATABASE_URL="$$(cat /run/secrets/<app>_database_url)"
    exec node dist/server.js
```
(or support `*_FILE` env vars natively). The user creates them on the VPS: `printf '%s' "<value>" | docker secret create <app>_database_url -` (Swarm secrets are immutable: to rotate, create `..._v2` and change the stack). Keep a `.env.example` listing names only.

### Database / telemetry

- Postgres is the shared instance on `database-network` (host `postgres`). Ask the user to create a dedicated DB + role per app; put the URL in a secret.
- Telemetry: join `monitoring-network`, set `OTEL_EXPORTER_OTLP_ENDPOINT=http://alloy:4318`, `OTEL_SERVICE_NAME=<app>`. Metrics/logs/traces then reach Grafana. Reference implementation: `~/repos/vps/peninei/backend` and `infrastructure/monitoring/test-app`.

## 3. CI (GitHub Actions -> registry)

Design (from `docs/ci-cd.md` in the VPS repo):

| Trigger | Result |
| --- | --- |
| push to `main` touching the image's folder | build, push `:latest` |
| manual `release` dispatch | build from `main`, push `:YYYY.MM.DD.REV` (REV = next free number today, UTC) |
| pull request | build only, **no push, no secrets** |

Registry retention keeps `latest` + the 5 newest dated tags per repo = rollback window.

Credentials: GitHub **environment** `registry` (deployment branches = `main` only) holding secrets `REGISTRY_USERNAME` (`ci`) and `REGISTRY_PASSWORD`; repo **variable** `REGISTRY=registry.abrahamgreenberg.co.uk`. Image repo path: `apps/<app>` (or `apps/<app>-<service>`).

Security rules (public repos especially): `permissions: contents: read`; actions **pinned to full commit SHAs** with a version comment (below SHAs are known-good, but verify/refresh with `gh api repos/<owner>/<repo>/git/ref/tags/<tag>` and let Dependabot maintain them); `persist-credentials: false`; never `pull_request_target` with secrets; pass `workflow_dispatch` inputs through `env:`, never `${{ }}` inside `run:`; secrets only in the push/dispatch jobs.

### `.github/workflows/latest.yml`

```yaml
name: latest
on:
  push:
    branches: [main]
    paths: ["<context>/**"]          # one workflow per image in multi-image repos; omit paths for single-image repos
  workflow_dispatch: {}
permissions:
  contents: read
concurrency:
  group: latest-<image>
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    environment: registry
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with: { persist-credentials: false }
      - uses: docker/setup-buildx-action@f87e5991a6d7451dcb8d9637bfbc97413f497069 # v4.4.1
      - uses: docker/login-action@dbcb813823bdd20940b903addbd779551569679f # v4.6.0
        with:
          registry: ${{ vars.REGISTRY }}
          username: ${{ secrets.REGISTRY_USERNAME }}
          password: ${{ secrets.REGISTRY_PASSWORD }}
      - uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0
        with:
          context: <context>
          platforms: linux/amd64
          push: true
          tags: ${{ vars.REGISTRY }}/apps/<app>:latest
          # build-args: |
          #   VITE_API_URL=${{ vars.VITE_API_URL }}
          labels: |
            org.opencontainers.image.source=${{ github.server_url }}/${{ github.repository }}
            org.opencontainers.image.revision=${{ github.sha }}
          cache-from: type=gha,scope=<app>
          cache-to: type=gha,scope=<app>,mode=max
```

If the repo has several images, don't copy this N times: extract the steps into a **composite action** (`.github/actions/build-image/action.yml` with inputs registry/username/password/image/context/tag/build-args; see `~/repos/vps/.github/actions/build-image/action.yml`) and keep one tiny caller per image. It must be a composite action, not a reusable workflow: reusable workflows don't receive environment secrets.

### `.github/workflows/release.yml`

Copy `~/repos/vps/.github/workflows/release.yml` and `~/repos/vps/.github/scripts/next-release-tag.sh` and trim the `choice` options / `case` to this repo's images. Behavior: `workflow_dispatch`, `if: github.ref == 'refs/heads/main'`, `environment: registry`, per-image `concurrency` (no `cancel-in-progress`), computes the tag as `date -u +%Y.%m.%d` plus (highest REV for today from `https://$REGISTRY/v2/<repo>/tags/list` + 1; 404 = first push), then builds and pushes it. Check the copy builds against the images that exist here.

### `.github/workflows/pr.yml`

On `pull_request`: same buildx + `build-push-action` with `push: false`, **no `environment`, no secrets, no login**. Optionally `actionlint` and `docker stack config`-style validation (`docker compose -f stack.yml config -q`).

### `.github/dependabot.yml`

`github-actions` at `/`, `docker` for each Dockerfile directory, plus the app's package ecosystem (`npm`, `pip`, ...), weekly, `cooldown.default-days: 7`.

## 4. One-time setup checklist (print this for the user)

GitHub (do **before** pushing workflows; an environment created implicitly by a workflow has no protection):
1. Settings -> Actions -> General: allow GitHub-owned + `docker/*` actions, require SHA pinning; require approval for all outside collaborators.
2. Settings -> Environments -> new `registry`, deployment branches = `main` only.
   `gh secret set REGISTRY_USERNAME --env registry --body ci` and `gh secret set REGISTRY_PASSWORD --env registry` (the `ci` password is in the password manager; created by `infrastructure/registry/create-secrets.sh` in the VPS repo).
3. `gh variable set REGISTRY --body registry.abrahamgreenberg.co.uk` (plus any build-arg variables).
4. Ruleset on `main`: block deletion and force pushes.

VPS / platform:
5. DNS: wildcard already covers `<app>.abrahamgreenberg.co.uk`; verify with `dig +short <host> @1.1.1.1`.
6. Create Swarm secrets and (if needed) the Postgres DB + role.
7. Push to `main` -> `latest` image builds -> run the `release` workflow -> in Portainer: Stacks -> Add stack with `stack.yml`, set `APP_TAG` to the dated tag, deploy. Update: change the tag and "Re-pull image and redeploy". Rollback: set the previous tag.
8. Check: `https://<host>` serves with a valid cert; for SSO apps an incognito window redirects to GitHub login.

## 5. Final checks before handing back

- `docker build` each Dockerfile locally if Docker is available; `docker compose -f stack.yml config -q` to validate YAML.
- Every service: non-root, healthcheck, memory limit, `start-first` + `failure_action: rollback`, CrowdSec or SSO middleware, unique router names, `deploy.labels`, correct container port.
- No secrets or real values in committed files; `.dockerignore` excludes `.env*`.
- Add a short `README` section: what it is, image names, how to release, which env vars/secrets it needs.
- Optional follow-ups worth mentioning: Trivy image scan in CI, Grafana alerts for the app, adding a `release` environment with a required reviewer.
