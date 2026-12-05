# HTTP Contract Delta: Sub-path Deployment

Extends [001 HTTP contract](../../001-santa-observer-mvp/contracts/http-api.md). Everything in it
still holds, with every app path moved under the prefix `P` (`BASE_PATH`, default `/santa`).

## Paths

| Request                | Response                                                                    |
| ---------------------- | --------------------------------------------------------------------------- |
| `GET P/api/time`       | as 001 `GET /api/time`                                                      |
| `GET P/config.json`    | as 001 `GET /config.json`                                                   |
| `GET P/healthz`        | as 001 `GET /healthz` (container health check)                              |
| `GET P/assets/*`, `P/data/*` | as 001 hashed files (immutable; real uncached `404` when missing)     |
| `GET P/` and `P/<other>` | as 001 SPA fallback (`index.html`, `no-cache`)                            |
| `GET P` (no slash)     | `308`, `Location: P/` plus `?<query>` when the request had one               |
| `GET /`                | `308`, `Location: P/`                                                       |
| any other path         | `404` `text/plain`, `Cache-Control: no-store`                               |

- `Location` values are host-relative paths (no scheme, host or port), so they are correct
  behind the reverse proxy and on the direct container port.
- Security headers (001) are present on every response above, including redirects and 404s.
  Exception unchanged: Caddy's automatic HTTP-to-HTTPS redirect in HTTPS mode.
- The page references assets, icons and route data as absolute paths starting with `P/`, and
  fetches `P/config.json` and `P/api/time`. It makes no same-origin request outside `P/`.

## Configuration

| Variable    | Default  | Where             | Rule                                                        |
| ----------- | -------- | ----------------- | ----------------------------------------------------------- |
| `BASE_PATH` | `/santa` | `.env`, build arg | `^(/[a-z0-9_-]+)+$`; invalid values fail the image build    |

Changing `BASE_PATH` requires a rebuild (`docker compose up -d --build`).
