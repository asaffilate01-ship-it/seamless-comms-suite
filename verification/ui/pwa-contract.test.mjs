import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const worker = readFileSync(new URL('../../public/omniqora-sw.js', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../../public/manifest.webmanifest', import.meta.url), 'utf8'));
const origin = 'https://workspace.example';
function fixture(network) {
  const handlers = new Map();
  const context = {
    self: { location: { origin }, addEventListener: (name, callback) => handlers.set(name, callback) },
    fetch: network, URL, Response,
  };
  vm.runInNewContext(worker, context);
  return {
    handlers,
    dispatch(path, options = {}) {
      let response;
      const request = { method: 'GET', mode: 'navigate', url: new URL(path, origin).href, ...options };
      handlers.get('fetch')({ request, respondWith: result => { response = result; } });
      return response;
    },
  };
}

test('manifest starts at the authenticated workspace and references local brand assets', () => {
  assert.equal(manifest.start_url, '/app');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512' && icon.type === 'image/png'));
  assert.ok(manifest.icons.every(icon => icon.src.startsWith('/brand/') && icon.purpose === 'any'));
});
test('online navigation preserves the exact server response including redirects and errors', async () => {
  for (const response of [Response.redirect(origin + '/auth'), new Response('denied', { status: 403 }), new Response('online')]) {
    const app = fixture(async () => response);
    assert.equal(await app.dispatch('/app/inbox'), response);
  }
});
test('offline workspace navigation provides only a generic, non-cached unavailable response', async () => {
  const app = fixture(async () => { throw new Error('network unavailable'); });
  const response = await app.dispatch('/app/crm?private=must-not-appear');
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
  const body = await response.text();
  assert.match(body, /Omniqora is offline/);
  assert.doesNotMatch(body, /must-not-appear/);
});
test('API calls, public links, auth, cross-origin requests and writes are never intercepted', () => {
  let calls = 0;
  const app = fixture(async () => { calls++; return new Response('network'); });
  for (const path of ['/api/platform/intelligence', '/auth', '/app-other', '/track/token', '/', 'https://external.example/app']) assert.equal(app.dispatch(path), undefined);
  assert.equal(app.dispatch('/app', { method: 'POST' }), undefined);
  assert.equal(app.dispatch('/app/data', { mode: 'cors' }), undefined);
  assert.equal(calls, 0);
  assert.deepEqual([...app.handlers.keys()], ['fetch']);
});
