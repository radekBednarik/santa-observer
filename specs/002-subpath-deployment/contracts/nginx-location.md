# Contract: Shared Nginx Location Block

File: `docker/nginx/santa-observer.locations.template` (Nginx `envsubst` template syntax).

Inputs (substituted by the owner by hand, or by the official Nginx image in CI):

| Placeholder        | Example                     | Meaning                                         |
| ------------------ | --------------------------- | ----------------------------------------------- |
| `${BASE_PATH}`     | `/santa`                    | Same value as the app's `BASE_PATH`             |
| `${SANTA_UPSTREAM}` | `http://127.0.0.1:8080`    | Scheme, host and port of the app; **no path**   |

Behaviour (goes inside the shared proxy's existing `server { }` block):

- `location = ${BASE_PATH}`: forwarded to the app like the location below (`proxy_pass`,
  `proxy_redirect off`, `Host`), so the app's own `308` with its security headers answers it.
- `location ${BASE_PATH}/`: `proxy_pass ${SANTA_UPSTREAM};` (no URI part: the full original path
  is forwarded, never stripped), HTTP/1.1, headers `Host`, `X-Real-IP`, `X-Forwarded-For`,
  `X-Forwarded-Proto`, `X-Forwarded-Host`.
- Matches nothing outside `${BASE_PATH}` and `${BASE_PATH}/...` (for example `/santaclaus` and
  `/wizard/` are untouched).
