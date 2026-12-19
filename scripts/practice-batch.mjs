// Trusted worker host only. No scheduler, provider or browser endpoint.
import { pathToFileURL } from 'node:url';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function runPracticeBatch(env, requestId, rpc) {
  const { PRACTICE_WORKER_ENABLED: enabled, PRACTICE_TENANT_ID: tenant,
    PRACTICE_PRODUCT_KEY: product, PRACTICE_BATCH_LIMIT: limit = '10' } = env;
  if (enabled !== 'true') throw new Error('Practice automation is disabled');
  if (!uuid.test(tenant) || !uuid.test(requestId) || !product ||
      !/^[a-z0-9][a-z0-9.-]{0,79}$/.test(product) || !/^([1-9]\d?|100)$/.test(limit))
    throw new Error('Invalid practice worker scope or request');
  const { data, error } = await rpc('run_scoped_practice_batch', {
    _tenant: tenant, _product: product, _request: requestId, _limit: Number(limit)
  });
  if (error || ![data?.generated, data?.reminders].every(n =>
    Number.isInteger(n) && n >= 0 && n <= Number(limit)))
    throw new Error('Practice batch unconfirmed. Retry with the original request ID.');
  return { generated: data.generated, reminders: data.reminders };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await runPracticeBatch(process.env, process.argv[2], async (name, input) => {
      const { createClient } = await import('@supabase/supabase-js');
      const url = new URL(process.env.SUPABASE_URL);
      if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
        throw new Error('Invalid Supabase endpoint');
      const client = createClient(url.origin, process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      return client.rpc(name, input);
    });
    console.log(JSON.stringify(result));
  } catch {
    console.error('Practice batch unconfirmed. Check worker settings and retry with the same request ID.');
    process.exitCode = 1;
  }
}
