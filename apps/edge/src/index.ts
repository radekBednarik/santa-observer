// Cloudflare Worker entry (apps/edge/wrangler.jsonc `main`).
import { handle, type Env } from './handler.ts';

export default {
  fetch: (request: Request, env: Env): Promise<Response> => handle(request, env),
};
