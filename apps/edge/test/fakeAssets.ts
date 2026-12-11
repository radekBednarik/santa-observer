// A stand-in for the Workers static-assets binding: serves a fixed set of files by path and
// answers 404 otherwise, like the real binding with not_found_handling "none".

export interface FakeAsset {
  readonly body: string;
  readonly type: string;
}

export function fakeAssets(files: Readonly<Record<string, FakeAsset>>) {
  const requested: string[] = [];
  return {
    requested,
    fetch(request: Request): Promise<Response> {
      const path = new URL(request.url).pathname;
      requested.push(path);
      const file = files[path === '/' ? '/index.html' : path];
      if (!file) return Promise.resolve(new Response('Not Found', { status: 404 }));
      return Promise.resolve(
        new Response(request.method === 'HEAD' ? null : file.body, {
          headers: { 'Content-Type': file.type, ETag: '"abc"' },
        }),
      );
    },
  };
}

export const SITE = {
  '/index.html': { body: '<!doctype html><div id="root"></div>', type: 'text/html' },
  '/favicon.svg': { body: '<svg/>', type: 'image/svg+xml' },
  '/assets/index-abc.js': { body: 'console.log(1)', type: 'application/javascript' },
} as const satisfies Record<string, FakeAsset>;
