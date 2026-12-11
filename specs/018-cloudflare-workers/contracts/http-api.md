# HTTP Contract Delta: Cloudflare Workers Target

Extends [002 HTTP contract](../../002-subpath-deployment/contracts/http-api.md). On the Pi nothing
changes. On Cloudflare the prefix `P` is empty (the app is at the site root) and the rows below
apply. "Headers" means the four security headers ([data-model](../data-model.md#security-headers)).

## Paths (Cloudflare)

| Request                         | Runs Worker | Response                                                                                         |
| ------------------------------- | ----------- | ------------------------------------------------------------------------------------------------ |
| `GET/HEAD /api/time`            | yes         | `200` `application/json` `{"serverTimeMs": <int>}`, `Cache-Control: no-store`, headers            |
| `GET/HEAD /config.json`         | yes         | `200` `application/json`, the 8 keys of 001/004/015, `Cache-Control: no-cache`, headers           |
| `GET/HEAD /healthz`             | yes         | `200` `text/plain; charset=utf-8` `ok`, headers                                                   |
| other method on the 3 above     | yes         | `405` `text/plain`, `Allow: GET, HEAD`, `Cache-Control: no-store`, headers                        |
| `/assets/<existing>.mjs` (map web worker) | yes | the file, `Cache-Control: public, max-age=31536000, immutable`, headers with the deployment's CSP |
| `/assets/<existing>` (other types), `/data/<existing>` | no | the file, `Cache-Control: public, max-age=31536000, immutable`, headers with the **default** CSP (`_headers`) |
| `/assets/<missing>`, `/data/<missing>`   | no          | `404`, empty body, the `_headers` rule (headers with the default CSP and the immutable cache rule); see spec "Implementation finding" |
| `GET /<existing unhashed file>` | yes         | the file, `Cache-Control: no-cache`, headers                                                     |
| `GET /` and `GET /<other>`      | yes         | `index.html`, `200` `text/html`, `Cache-Control: no-cache`, headers (SPA fallback)                |
| any request, settings invalid   | yes         | `500` `text/plain; charset=utf-8` naming the variable, `Cache-Control: no-store`, headers with the default CSP |

- No prefix redirects (there is no prefix). `Server` is Cloudflare's own (`cloudflare`).
- `.mjs` is served with a JavaScript type and `.glb` as `model/gltf-binary`.
- A `HEAD` answer has the same status and headers as `GET` and no body.
- Conditional requests (`If-None-Match`) on files keep the asset layer's `304` behaviour; the
  Worker adds its headers to the `304`.

## Configuration (Cloudflare)

| Setting          | Where                                   | Default             |
| ---------------- | --------------------------------------- | ------------------- |
| map settings     | Worker variables (dashboard), plain text | shared defaults     |
| URL prefix       | fixed `/`                               | n/a                 |
| Worker name      | `wrangler.jsonc` `name`                 | `santa-observer`    |

`wrangler deploy` keeps dashboard variables (`keep_vars: true`, no `vars` in the file).

## Pi delta

- `BASE_PATH=/` is refused by the image build (`docker compose up -d --build` fails with a
  message) and by the entrypoint.
