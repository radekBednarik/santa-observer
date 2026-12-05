# HTTP Contract Delta: Sub-path Deployment

Extends [001 HTTP contract](../../001-santa-observer-mvp/contracts/http-api.md). Everything in it
still holds, with every app path moved under the prefix `P` (`BASE_PATH`, default `/santa`) and
the changes listed under "Server".

## Paths

| Request                      | Response                                                     |
| ---------------------------- | ------------------------------------------------------------ |
| `GET P/api/time`             | as 001 `GET /api/time`                                       |
| `GET P/config.json`          | as 001 `GET /config.json`                                    |
| `GET P/healthz`              | as 001 `GET /healthz` (container health check)               |
| `GET P/assets/*`, `P/data/*` | as 001 hashed files (immutable; real uncached `404` if missing) |
| `GET P/` and `P/<other>`     | as 001 SPA fallback (`index.html`, `no-cache`)               |
| `GET P` (no slash)           | `308`, `Location: P/` plus `?<query>` when present           |
| `GET /`                      | `308`, `Location: P/`                                        |
| any other path               | `404` `text/plain`, `Cache-Control: no-store`                |

- `Location` values are host-relative paths (no scheme, host or port).
- Security headers (001) are on every response above, including redirects and 404s.
- The page references assets, icons and route data as absolute paths starting with `P/` and
  fetches `P/config.json` and `P/api/time`. It makes no same-origin request outside `P/`.

## Server

- Served by Nginx (Alpine `nginx` package on `alpine:3.24`), container port 8080, published as `WEB_PORT`.
- `Server: nginx` without a version (001 had no `Server` header).
- Compression: gzip (001 also offered zstd).
- `.mjs` files are served as `application/javascript`.
- No access logs.
- HTTPS mode (`SITE_ADDRESS`, `HTTPS_PORT`, automatic certificates) is removed: plain HTTP only.

## Configuration

| Variable          | Default  | Where             | Rule                                                     |
| ----------------- | -------- | ----------------- | -------------------------------------------------------- |
| `BASE_PATH`       | `/santa` | `.env`, build arg | `^(/[a-z0-9_-]+)+$`; invalid values fail the image build |
| `WEB_PORT`        | `8080`   | `.env`            | host port, chosen not to overlap with other apps         |
| map settings (001) | as 001  | `.env`            | no `"`, `'`, `\` or `$` (inserted verbatim into the Nginx configuration) |

Changing `BASE_PATH` requires a rebuild (`docker compose up -d --build`).
