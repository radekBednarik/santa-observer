# Data Model: Sub-path Deployment

No persisted data. One configuration value:

## BasePath

| Field     | Type   | Example   | Rules                                                                 |
| --------- | ------ | --------- | --------------------------------------------------------------------- |
| raw value | string | `/santa`  | From `BASE_PATH`; unset or empty means `/santa`                       |
| normalised | string | `/santa/` | raw value + `/`; used as Vite `base` and `import.meta.env.BASE_URL` |

Validation (`resolveBasePath`): raw must match `^(/[a-z0-9_-]+)+$`, so it starts with `/`, has no
trailing slash, is not `/` alone, and has no empty segments, dots, spaces, uppercase or other
characters. On failure: error message naming `BASE_PATH`, the bad value and an example
(`BASE_PATH=/santa`).

Consumers: Vite build (`base`), the page at runtime (`import.meta.env.BASE_URL`), Caddy
(`{$BASE_PATH}`), health checks (`$BASE_PATH`), the Nginx snippet (`${BASE_PATH}`).
