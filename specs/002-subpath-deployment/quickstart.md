# Quickstart: Validate Sub-path Deployment

Prerequisites: Docker with Compose v2, Node 26, `pnpm install`.

## 1. Unit tests (prefix validation)

```bash
pnpm --filter @santa/web test -- basePath
```

Expected: valid prefixes normalise to `<prefix>/`; invalid ones (`santa`, `/santa/`, `/`,
`/Santa`, `/a b`, `/a//b`, `/..`) throw an error naming `BASE_PATH`.

## 2. Direct container at the default prefix

```bash
docker compose up -d --build --wait
curl -sI http://localhost:8080/            # 308, location: /santa/
curl -sI http://localhost:8080/santa       # 308, location: /santa/
curl -s  http://localhost:8080/santa/healthz   # ok
curl -sI http://localhost:8080/other       # 404
```

## 3. Behind the test reverse proxy (as on the Pi)

```bash
docker compose -f compose.yaml -f compose.proxy.yaml up -d --build --wait
curl -s http://localhost:8081/wizard/      # neighbour stand-in answers
E2E_BASE_URL=http://localhost:8081/santa/ E2E_NEIGHBOUR_URL=http://localhost:8081/wizard/ pnpm e2e
```

Expected: the whole suite passes, including `subpath.spec.ts` (all requests under `/santa/`).

## 4. Another prefix

```bash
BASE_PATH=/xmas docker compose -f compose.yaml -f compose.proxy.yaml up -d --build --wait
curl -s http://localhost:8081/xmas/healthz # ok
curl -sI http://localhost:8081/santa/      # 404 from the proxy (not routed)
```

## 5. Invalid prefix

```bash
BASE_PATH=santa docker compose build web   # fails, message names BASE_PATH
```

## 6. On the Pi

Follow README "Behind a shared reverse proxy": set `BASE_PATH`/`WEB_PORT` in `.env`, add the
rendered snippet from `docker/nginx/santa-observer.locations.template` to the shared Nginx,
`nginx -t && nginx -s reload`, open `http://<pi-address>/santa/`.
