import { handleLookup } from './lookup';

interface Env { ASSETS: { fetch: (req: Request) => Promise<Response> } }

export default {
  async fetch(request: Request, env: Env, ctx: { waitUntil: (p: Promise<unknown>) => void }): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/lookup' && request.method === 'GET') {
      const cache = (caches as unknown as { default: Cache }).default;
      const hit = await cache.match(request);
      if (hit) return hit;
      const res = await handleLookup(url);
      if (res.ok || res.status === 404) ctx.waitUntil(cache.put(request, res.clone()));
      return res;
    }
    return env.ASSETS.fetch(request);
  },
};
