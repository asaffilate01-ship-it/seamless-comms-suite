const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const tools = new Set(['criclume_match_summary', 'criclume_media_inventory']);
const labels = new Set(['0', '1', '2', '3', '4', '5', '6', 'W', 'Wd', 'Nb', '·', '?']);
const statuses = new Set(['live', 'completed', 'innings_break', 'draft', 'scheduled', 'unknown']);
const policy = 'aggregates_only;no_children_or_biometrics;human_review_required';
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const count = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const exactKeys = (v, keys) =>
  object(v) && Object.keys(v).sort().join(',') === [...keys].sort().join(',');
const date = (v) => typeof v === 'string' && v.length <= 50 && Number.isFinite(Date.parse(v));

/** The remote tool response is untrusted. Only return the bounded source receipt. */
export function validateCricketToolReceipt(result, expected, now = Date.now()) {
  if (
    !tools.has(expected.tool) || !uuid.test(expected.organisationId) ||
    !uuid.test(expected.matchId) || !date(expected.sourceRevision) ||
    !Number.isFinite(now) || !object(result) || result.isError !== false ||
    !Array.isArray(result.content) || result.content.length !== 1 ||
    !exactKeys(result.content[0], ['type', 'text']) ||
    result.content[0].type !== 'text' ||
    typeof result.content[0].text !== 'string' ||
    Buffer.byteLength(result.content[0].text, 'utf8') > 4096
  ) throw new Error('MCP evidence refused');
  let receipt;
  try { receipt = JSON.parse(result.content[0].text); }
  catch { throw new Error('MCP evidence refused'); }
  const common = ['receiptVersion', 'organisationId', 'matchId', 'sourceRevision', 'observedAt'];
  const observed = object(receipt) && date(receipt.observedAt) ? Date.parse(receipt.observedAt) : NaN;
  if (
    !object(receipt) || receipt.receiptVersion !== 'criclume.mcp-evidence.v1' ||
    receipt.organisationId !== expected.organisationId || receipt.matchId !== expected.matchId ||
    receipt.sourceRevision !== expected.sourceRevision ||
    !Number.isFinite(observed) || new Date(observed).toISOString() !== receipt.observedAt ||
    observed > now + 10000 || now - observed >= 120000
  ) throw new Error('MCP evidence scope or revision unverified');
  if (expected.tool === 'criclume_match_summary') {
    const e = receipt.evidence;
    if (
      !exactKeys(receipt, [...common, 'evidence']) ||
      !exactKeys(e, ['runs','wickets','overs','target','recent','matchStatus','evidencePolicy']) ||
      !(e.runs === null || count(e.runs, 2000)) ||
      !(e.wickets === null || count(e.wickets, 10)) ||
      !(e.target === null || count(e.target, 3000)) ||
      !(e.overs === null || typeof e.overs === 'string' && /^\d{1,3}\.\d$/.test(e.overs)) ||
      !Array.isArray(e.recent) || e.recent.length > 6 || e.recent.some((v) => !labels.has(v)) ||
      !statuses.has(e.matchStatus) || e.evidencePolicy !== policy
    ) throw new Error('Unsafe cricket aggregates');
  } else if (
    !exactKeys(receipt, [...common, 'sampledFiles','images','videos','hasMore','externalMediaExecutionEnabled']) ||
    !count(receipt.sampledFiles, 100) || !count(receipt.images, 100) || !count(receipt.videos, 100) ||
    receipt.images + receipt.videos > receipt.sampledFiles ||
    typeof receipt.hasMore !== 'boolean' || receipt.externalMediaExecutionEnabled !== false
  ) throw new Error('Unsafe media inventory');
  return { isError: false, content: [{ type: 'text', text: JSON.stringify(receipt) }] };
}

export async function readCricketTool({ binding: b, tool, matchId, sourceRevision, userToken, fetcher = fetch }) {
  const bindingCurrent = () => Number.isFinite(Date.parse(b?.expiresAt)) && Date.parse(b.expiresAt) > Date.now();
  if (
    !b || b.enabled !== true || b.reviewed !== true || b.productKey !== 'criclume' ||
    !uuid.test(b.tenantId) || !uuid.test(b.organisationId) || !uuid.test(matchId) ||
    !tools.has(tool) || !Array.isArray(b.allowedTools) || !b.allowedTools.includes(tool) ||
    !bindingCurrent() || !date(sourceRevision) ||
    typeof userToken !== 'string' || userToken.length < 32 || userToken.length > 16000
  ) throw new Error('Scoped MCP approval required');
  const url = new URL(b.endpoint);
  if (
    url.protocol !== 'https:' || url.hostname !== b.allowedHost ||
    !url.hostname.endsWith('.supabase.co') || url.port || url.username || url.password ||
    url.search || url.hash || url.pathname !== '/functions/v1/criclume-mcp'
  ) throw new Error('Unapproved MCP endpoint');

  async function send(id, method, params) {
    if (!bindingCurrent()) throw new Error('Scoped MCP approval expired');
    const r = await fetcher(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: {
        authorization: `Bearer ${userToken}`, 'content-type': 'application/json',
        accept: 'application/json', 'MCP-Protocol-Version': '2025-06-18',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    });
    if (!r.ok) throw new Error('MCP request refused');
    if (id === undefined && r.status === 202) return null;
    const reader = r.body?.getReader();
    if (!reader) throw new Error('Empty MCP reply');
    let size = 0;
    const chunks = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16000) { await reader.cancel(); throw new Error('MCP reply too large'); }
      chunks.push(value);
    }
    const p = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!object(p) || p.jsonrpc !== '2.0' || p.id !== id || p.error) throw new Error('Invalid MCP reply');
    return p.result;
  }
  const hello = await send(1, 'initialize', {
    protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'omniqora-criclume', version: '1.0.0' },
  });
  if (hello?.protocolVersion !== '2025-06-18' || !hello.capabilities?.tools)
    throw new Error('Unsupported MCP version');
  await send(undefined, 'notifications/initialized', {});
  const result = await send(2, 'tools/call', { name: tool, arguments: { organisationId: b.organisationId, matchId } });
  if (!bindingCurrent()) throw new Error('Scoped MCP approval expired');
  return validateCricketToolReceipt(result, { tool, organisationId: b.organisationId, matchId, sourceRevision });
}
