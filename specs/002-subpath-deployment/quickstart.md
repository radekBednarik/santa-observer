# Quickstart: Validate Sub-path Deployment

Prerequisites: Docker with Compose v2, Node 26, `pnpm install`.

## 1. Unit tests (prefix validation, prefixed requests)

```bash
pnpm --filter @santa/web test
```

Expected: valid prefixes normalise to `<prefix>/`; invalid ones (`santa`, `/santa/`, `/`,
`/Santa`, `/a b`, `/a//b`, `/..`) throw an error naming `BASE_PATH`; config, time and icon requests
go under the (stubbed) base URL.

## 2. The stack at the default prefix

```bash
docker compose up -d --build --wait            # web becomes healthy
curl -sI http://localhost:8080/                # 308, location: /santa/
curl -sI http://localhost:8080/santa           # 308, location: /santa/
curl -s  http://localhost:8080/santa/healthz   # ok
curl -s  http://localhost:8080/santa/api/time  # {"serverTimeMs": <integer>}
curl -sI http://localhost:8080/other           # 404
```

## 3. End-to-end suite

```bash
pnpm e2e        # baseURL http://localhost:8080/santa/
```

Expected: the whole suite passes, including `subpath.spec.ts` (all requests under `/santa/`).

## 4. Another prefix and port

```bash
BASE_PATH=/xmas WEB_PORT=8099 docker compose up -d --build --wait
curl -s  http://localhost:8099/xmas/healthz    # ok
curl -sI http://localhost:8099/santa/          # 404
```

## 5. Invalid prefix

```bash
BASE_PATH=santa docker compose build web       # fails, message names BASE_PATH
```

## 6. On the Pi

Follow README "Deploying on a Raspberry Pi 5": set `WEB_PORT` (free port) and optionally
`BASE_PATH` in `.env`, `docker compose up -d --build`, open `http://<pi-address>:<WEB_PORT>/santa/`.
