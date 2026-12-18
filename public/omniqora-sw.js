/* Online-first navigation only. Never cache or queue private workspace data. */
const offlinePage = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Omniqora — Offline</title><style>body{margin:0;background:#f8fafc;color:#172033;font:1rem system-ui,sans-serif;display:grid;min-height:100vh;place-items:center}main{max-width:34rem;padding:2rem}h1{font-size:1.5rem}p{line-height:1.6}</style><main><h1>Omniqora is offline</h1><p>A connection is required to access your workspace. Reconnect and reload this page. No operation has been confirmed or queued by this offline screen.</p><p lang="de">Keine Internetverbindung. Stellen Sie die Verbindung wieder her und laden Sie die Seite neu. Dieser Offline-Bildschirm bestätigt oder speichert keine Vorgänge.</p></main></html>`;

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Only the workspace and its child pages, never public callbacks or API routes.
  if (url.pathname !== '/app' && !url.pathname.startsWith('/app/')) return;
  event.respondWith(fetch(request).catch(() => new Response(offlinePage, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
      'X-Content-Type-Options': 'nosniff',
    },
  })));
});
