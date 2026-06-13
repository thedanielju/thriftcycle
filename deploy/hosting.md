# ThriftCycle Hosting

This runbook lives in `deploy/` because this folder contains deployment-facing configuration owned by the repo rather than by the live server.

The files in `deploy/` are infrastructure artifacts:

- Nginx site templates
- backend service units
- environment templates
- deployment notes tied directly to those templates

This is the right place for small, concrete deployment assets that should be versioned with the application code.

## Recommended Production Shape

ThriftCycle should live on one canonical site:

- `https://thriftcycle.tech/` serves the Vite frontend build
- `https://thriftcycle.tech/capture/*` is the same-origin iPhone companion entry
- `https://thriftcycle.tech/api/*` reverse proxies to the FastAPI backend
- `https://thriftcycle.tech/demo-assets/*` serves the local-only demo dataset images through the backend
- `https://www.thriftcycle.tech/*` redirects to the apex hostname

This repo does not need a separate `api.thriftcycle.tech` subdomain today. The frontend already expects a single `VITE_API_BASE_URL`, the backend is path-safe behind `/api`, and same-origin deployment avoids unnecessary CORS and cookie complexity.

## Hosted Demo Principle

For a repeatable hosted public demo, treat these as separate controls:

1. backend API protection key
2. browser-visible public-demo Vite key
3. Nginx ingress behavior
4. frontend publish command

The set-and-forget shape is:

- set the backend `BACKEND_API_KEY` once
- write the same intentionally public demo key once to `frontend/.env.public-demo.local`
- install the current repo Nginx config once so `/api` is proxied without browser Basic auth
- use `deploy/scripts/publish_public_frontend.sh` for every future frontend redeploy

This avoids retyping env vars on every publish and prevents old Nginx auth settings from reappearing by accident.

## Canonical Repo-Side Deploy Assets

- `deploy/nginx/thriftcycle.tech.conf`
- `deploy/systemd/thriftcycle-backend.service`
- `deploy/systemd/thriftcycle-backend.env.example`
- `deploy/scripts/install_backend_system_service.sh`
- `deploy/scripts/write_public_demo_frontend_env.sh`
- `deploy/scripts/publish_public_frontend.sh`
- `deploy/scripts/install_public_nginx.sh`

## One-Time Hosted Demo Setup

Replace `<deploy-host>` with the SSH target for your Linux host before running
the examples below. The examples assume the repo is checked out at
`/opt/thriftcycle` and the backend runs as a dedicated `thriftcycle` service
user.

### 1. Set the backend API key once

Prefer the canonical backend env file:

```bash
ssh -t <deploy-host> '
  sudo mkdir -p /etc/thriftcycle &&
  sudo install -m 0600 -o root -g root /opt/thriftcycle/deploy/systemd/thriftcycle-backend.env.example /etc/thriftcycle/thriftcycle-backend.env &&
  sudo editor /etc/thriftcycle/thriftcycle-backend.env
'
```

Set:

```text
BACKEND_API_KEY=<intentional-public-demo-key>
```

If the hosted browser demo will call protected routes directly, this key is no longer secret in practice because it will be baked into the frontend bundle.

### 1b. Install the canonical backend system service once

Create the service account if needed, then install the repo-owned system service that reads `/etc/thriftcycle/thriftcycle-backend.env`:

```bash
ssh -t <deploy-host> '
  sudo useradd --system --home /opt/thriftcycle --shell /usr/sbin/nologin thriftcycle 2>/dev/null || true &&
  sudo mkdir -p /opt/thriftcycle/backend/.runtime/captures &&
  sudo chown -R thriftcycle:thriftcycle /opt/thriftcycle/backend/.runtime &&
  cd /opt/thriftcycle &&
  ./deploy/scripts/install_backend_system_service.sh
'
```

### 2. Write the frontend public-demo env once

On `<deploy-host>`, write the browser bundle env that future frontend deploys will reuse:

```bash
ssh <deploy-host> '
  cd /opt/thriftcycle &&
  ./deploy/scripts/write_public_demo_frontend_env.sh <intentional-public-demo-key>
'
```

That creates:

```text
/opt/thriftcycle/frontend/.env.public-demo.local
```

The file is intentionally local-only and ignored by git via `*.local`.

### 3. Install the current public Nginx config once

The current repo Nginx file removes the browser Basic-auth gate from `/api` and proxies `/demo-assets` for the local dataset while preserving same-origin backend paths:

```bash
ssh -t <deploy-host> '
  cd /opt/thriftcycle &&
  ./deploy/scripts/install_public_nginx.sh
'
```

After this, future frontend-only redeploys do not need a separate Nginx step unless the host config is overwritten.

These files describe the intended production setup on the Ubuntu host.

## Frontend Deployment

For repeatable hosted public-demo publishes, use the repo helper on `<deploy-host>`:

```bash
ssh <deploy-host> '
  cd /opt/thriftcycle &&
  ./deploy/scripts/publish_public_frontend.sh
'
```

What it does:

- runs `npm ci` automatically if frontend dependencies like `typescript` are missing
- reads `frontend/.env.public-demo.local` by default
- falls back to repo `.env` only if that local public-demo env is absent
- builds the frontend with same-origin `/api`
- syncs `frontend/dist/` to `/var/www/thriftcycle.tech/site/`

Important:

- if the helper is not used and `VITE_API_BASE_URL` is omitted, the built bundle stays mock-first by design
- the frontend should not be built against `https://thriftcycle.tech/api`; the relative `/api` path keeps the build portable across preview and production origins
- the public-demo Vite key should be an intentional demo key, not a secret production credential
- the mobile companion is part of the same frontend bundle, so publishing the frontend also ships `/capture/<session_id>?token=...`

## Backend Deployment

Recommended repo path on the Ubuntu host:

```text
/opt/thriftcycle
```

Recommended Python environment:

```bash
ssh <deploy-host> '
  cd /opt/thriftcycle &&
  python3 -m venv .venv &&
  . .venv/bin/activate &&
  pip install -r backend/requirements.txt
'
```

Materialize the local-only demo dataset assets in the repo checkout:

```bash
ssh <deploy-host> '
  cd /opt/thriftcycle &&
  . .venv/bin/activate &&
  python3 -m pip install -r datasets/requirements.txt &&
  python3 datasets/scripts/materialize_demo_dataset.py
'
```

That writes JPEGs to:

```text
/opt/thriftcycle/datasets/materialized/demo-assets/
```

These files are intentionally local-only and must not be committed.

Install the backend environment file:

```bash
ssh <deploy-host> '
  sudo mkdir -p /etc/thriftcycle &&
  sudo install -m 0600 -o root -g root /opt/thriftcycle/deploy/systemd/thriftcycle-backend.env.example /etc/thriftcycle/thriftcycle-backend.env
'
```

The production backend must load secrets only from:

```text
/etc/thriftcycle/thriftcycle-backend.env
```

Do not copy a repo-root `.env` file to the server. The repo `.env`, if present locally, is developer-only working-tree state and is not a production deployment artifact.

Then populate:

- `MONGODB_URI`
- `MONGODB_DB_NAME`
- `MONGODB_APP_NAME`
- `BACKEND_API_KEY` (Required for API protection; must match the public-demo frontend key if the hosted browser should call protected routes directly)
- `BACKEND_CORS_ORIGINS`
- `BACKEND_SEED_DEMO_DATA`
- `CAPTURE_STORAGE_DIR` only if the backend-local capture directory should not use the default under `backend/.runtime/captures`
- `CAPTURE_SESSION_TTL_MINUTES` only if phone sessions should live for something other than 8 hours
- `GOOGLE_APPLICATION_CREDENTIALS` if live iPhone capture classification should run through the vision adapter and Google Vision on the host instead of falling back to demo-asset matching and then a generic manual-review intake record

Recommended production values:

- `BACKEND_CORS_ORIGINS=https://thriftcycle.tech,https://www.thriftcycle.tech`
- `BACKEND_SEED_DEMO_DATA=0` once real production data should not be re-seeded on startup
- `CAPTURE_STORAGE_DIR=/opt/thriftcycle/backend/.runtime/captures` if you want the capture path to be explicit in host config
- `GOOGLE_APPLICATION_CREDENTIALS=/etc/thriftcycle/google-vision-service-account.json` for live iPhone capture classification on the host

Credential rotation:

- rotate the MongoDB Atlas database user's password if repo-root `.env` handling, terminal history, shared logs, or prior server copies make exposure uncertain
- revoke and reissue the Google service-account key JSON if its path or contents may have been exposed
- update `/etc/thriftcycle/thriftcycle-backend.env` with the new values and restart `thriftcycle-backend.service`

Install and start the service:

```bash
ssh <deploy-host> '
  sudo useradd --system --home /opt/thriftcycle --shell /usr/sbin/nologin thriftcycle 2>/dev/null || true &&
  sudo mkdir -p /opt/thriftcycle/backend/.runtime/captures &&
  sudo chown -R thriftcycle:thriftcycle /opt/thriftcycle/backend/.runtime &&
  cd /opt/thriftcycle &&
  ./deploy/scripts/install_backend_system_service.sh
'
```

Health check:

```bash
ssh <deploy-host> 'curl -sS http://127.0.0.1:8000/healthz'
curl -sS https://thriftcycle.tech/api/healthz
curl -H 'X-API-Key: <intentional-public-demo-key>' https://thriftcycle.tech/api/demo-items
curl -H 'X-API-Key: <intentional-public-demo-key>' -H 'Content-Type: application/json' -d '{"station_id":"production-station-01"}' https://thriftcycle.tech/api/capture-sessions
curl -I https://thriftcycle.tech/demo-assets/demo-01.jpg
```

Expected result:

- local loopback check returns backend JSON
- public `/api/healthz` returns backend JSON rather than `401` or `index.html`
- authenticated public `/api/demo-items` returns schema-compatible JSON
- authenticated public `/api/capture-sessions` returns JSON with a same-origin `/capture/...` connect URL
- public `/demo-assets/demo-01.jpg` returns image headers from the Ubuntu host dataset bundle

Notes:

- `127.0.0.1:8000` is the Ubuntu host loopback, not the Mac loopback
- `curl -I https://thriftcycle.tech/api/healthz` returns `405` because the health route supports `GET`, not `HEAD`
- same-origin `/api` existing at ingress is not enough to prove a live demo; the browser still needs a matching API key and schema-compatible data behind that path

## Nginx Deployment

The canonical Nginx file is:

```text
deploy/nginx/thriftcycle.tech.conf
```

It now includes:

- apex and `www` redirect behavior
- SPA routing for the frontend
- same-origin `/api` proxying to `127.0.0.1:8000`
- a larger `/api` body allowance so iPhone shutter uploads fit without bypassing same-origin ingress
- same-origin `/demo-assets` proxying to `127.0.0.1:8000`
- conservative security headers
- long-lived caching for built `/assets/`

Deploy it with:

```bash
ssh <deploy-host> '
  cd /opt/thriftcycle &&
  ./deploy/scripts/install_public_nginx.sh
'
```

## DNS And TLS

Current public behavior indicates the zone is already proxied through Cloudflare. The intended TLS posture is:

- Cloudflare proxy enabled if desired
- Cloudflare SSL/TLS mode set to `Full (strict)`
- origin certificate still managed on the Ubuntu host with Let's Encrypt

Recommended renewal check:

```bash
ssh -t <deploy-host> 'sudo certbot renew --dry-run'
```

If HTTP-01 renewal ever fails while Cloudflare proxying is enabled, temporarily switching the DNS records to `DNS only` during renewal or moving to a DNS challenge is the fallback path.

## Verification Checklist

After rollout, all of these should be true:

1. `curl -I https://thriftcycle.tech` returns `200`.
2. `curl -I https://www.thriftcycle.tech` returns a redirect to `https://thriftcycle.tech/`.
3. `GET https://thriftcycle.tech/api/healthz` reaches FastAPI JSON instead of returning `401` or the SPA shell.
4. `GET /api/demo-items` with the intentional public demo key returns JSON that matches the shipped schema.
5. `POST /api/capture-sessions` with the intentional public demo key returns JSON that includes a valid same-origin `/capture/...` connect URL.
6. `GET https://thriftcycle.tech/demo-assets/demo-01.jpg` returns a JPEG from the repo-local materialized dataset.
7. `https://thriftcycle.tech` loads the built app, the production station shows an iPhone QR card, and the browser network tab shows successful API calls under `/api/...` rather than silent mock fallback.
8. the frontend bundle was published by `deploy/scripts/publish_public_frontend.sh`, not by an ad hoc shell command with retyped env vars.
9. the active Nginx config on the host came from `deploy/nginx/thriftcycle.tech.conf`.
10. the backend service is healthy on the Ubuntu host and is the repo-owned system service, not the older user service.

## Repeatable Commands

After the one-time setup above, the normal hosted-demo refresh path is:

```bash
ssh <deploy-host> '
  cd /opt/thriftcycle &&
  ./deploy/scripts/publish_public_frontend.sh
'
```

If the host Nginx config ever drifts or gets overwritten, reapply it with:

```bash
ssh -t <deploy-host> '
  cd /opt/thriftcycle &&
  ./deploy/scripts/install_public_nginx.sh
'
```
