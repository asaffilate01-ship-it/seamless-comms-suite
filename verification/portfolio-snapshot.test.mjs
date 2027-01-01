import test from 'node:test';
import assert from 'node:assert/strict';
import { portfolioSnapshot } from '../src/modules/control-plane/portfolio-snapshot.ts';

const item = { tenant_id:'t', source_row:1, name:'Example', migration_stage:'inventory', notes:'omit', repository_url:'omit' };
test('only the three board comparison fields leave the workspace view', () => {
  assert.deepEqual(portfolioSnapshot('t',[item]), {
    schema:'omniqora.portfolio.v1', rows:[{source_row:1,name:'Example',migration_stage:'inventory'}]
  });
});
test('reject absent, mixed and ambiguous sources', () => {
  assert.throws(() => portfolioSnapshot('',[item]));
  assert.throws(() => portfolioSnapshot('t',[]));
  assert.throws(() => portfolioSnapshot('t',[item,{...item,source_row:2,tenant_id:'other'}]));
  assert.throws(() => portfolioSnapshot('t',[item,item]));
});
