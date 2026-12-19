import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshotAssignmentCurrent, snapshotDomains, snapshotServiceKeys, snapshotCredentialCurrent, snapshotEntitlementEnabled, confirmSnapshotConnection } from '../../src/modules/control-plane/snapshot-authority.ts';
const now = Date.parse('2026-12-12T12:00:00Z');
const stamp = new Date(now).toISOString(), earlier = new Date(now - 1000).toISOString(), later = new Date(now + 1000).toISOString();
const digest = 'a'.repeat(64);
const connection = { id:'connection', tenant_id:'tenant', product_key:'dishbee', external_tenant_id:'source', status:'configured', credential_hash:digest, credential_expires_at:later };
test('credential expiry is strict at the boundary and missing or corrupt dates fail closed', () => {
  for (const expiry of [undefined, '', 'invalid', earlier, stamp, 123]) assert.equal(snapshotCredentialCurrent(expiry, now), false);
  assert.equal(snapshotCredentialCurrent(null, now), true);
  assert.equal(snapshotCredentialCurrent(later, now), true);
  assert.equal(snapshotCredentialCurrent(null, NaN), false);
});
test('active and trial entitlements require a valid current interval', () => {
  const active = { status:'active', valid_from:earlier, valid_until:later };
  assert.equal(snapshotEntitlementEnabled(active, now), true);
  assert.equal(snapshotEntitlementEnabled({...active, status:'trial', valid_from:stamp, valid_until:null}, now), false);
  for (const patch of [{status:'suspended'}, {valid_from:later}, {valid_from:undefined}, {valid_from:'invalid'}, {valid_until:stamp}, {valid_until:earlier}, {valid_until:undefined}, {valid_until:''}]) assert.equal(snapshotEntitlementEnabled({...active,...patch}, now), false);
});
function fixture(overrides:Record<string, unknown> = {}) {
  const row:Record<string, any> = {...connection,...overrides};
  const predicates:Array<()=>boolean> = [];
  let writes = 0, patch:Record<string, unknown> = {};
  const q = {
    update(value:Record<string,unknown>) { patch=value; return q; },
    eq(key:string,value:unknown) { predicates.push(()=>row[key]===value); return q; },
    is(key:string,value:unknown) { predicates.push(()=>row[key]===value); return q; },
    gt(key:string,value:string) { predicates.push(()=>typeof row[key]==='string' && row[key]>value); return q; },
    select() { return q; },
    async maybeSingle() { if (!predicates.every(f=>f())) return {data:null,error:null}; writes++; Object.assign(row,patch); return {data:{id:row.id},error:null}; },
  };
  return { row, db:{from(table:string){assert.equal(table,'product_connections');return q;}}, writes:()=>writes };
}
test('snapshot verification cannot resurrect a rotated, revoked, rebound or expiry-changed credential', async () => {
  for (const patch of [{credential_hash:'b'.repeat(64)}, {status:'disabled'}, {tenant_id:'other'}, {product_key:'other'}, {external_tenant_id:'other'}, {credential_expires_at:earlier}, {credential_expires_at:null}]) {
    const f=fixture(patch); assert.equal(await confirmSnapshotConnection(f.db,connection,digest,now), false); assert.equal(f.writes(),0);
  }
  const good=fixture(); assert.equal(await confirmSnapshotConnection(good.db,connection,digest,now), true); assert.equal(good.row.status,'connected'); assert.equal(good.writes(),1);
  const nonExpiring=fixture({credential_expires_at:null}); assert.equal(await confirmSnapshotConnection(nonExpiring.db,{...connection,credential_expires_at:null},digest,now), true);
});
test('expired and malformed initial credentials cannot attempt a write', async () => {
  const f=fixture();
  assert.equal(await confirmSnapshotConnection(f.db,{...connection,credential_expires_at:stamp},digest,now),false);
  assert.equal(await confirmSnapshotConnection(f.db,{...connection,status:'disabled'},digest,now),false);
  assert.equal(await confirmSnapshotConnection(f.db,connection,'invalid',now),false);
  assert.equal(f.writes(),0);
});
test('published assignments and product boundaries gate shared workspace data', () => {
  assert.equal(snapshotAssignmentCurrent('active','active'),true);
  for (const state of ['requested','suspended','failed','cancelled',undefined]) {
    assert.equal(snapshotAssignmentCurrent(state,'active'),false);
    assert.equal(snapshotAssignmentCurrent('active',state),false);
  }
  const edge=(service_key:string,depends_on_service_key:string,required=true)=>({service_key,depends_on_service_key,required});
  assert.deepEqual([...snapshotServiceKeys([{service_key:'a'}],[
    edge('b','c'),edge('a','b'),edge('c','a'),edge('a','optional',false),edge('other','private')
  ])],['a','b','c']);
  const domains=[null,'a','b',''].map(product_key=>({product_key}));
  assert.deepEqual(snapshotDomains(domains,'a'),domains.slice(0,2));
});
