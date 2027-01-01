type Source = {
  tenant_id: string;
  source_row: number;
  name: string;
  migration_stage: string;
};

export function portfolioSnapshot(tenantId: string, assets: readonly Source[]) {
  if (!tenantId || !assets.length || assets.some(row => row.tenant_id !== tenantId)) {
    throw new Error('Expected a single authorised workspace');
  }
  const rows = assets.map(({ source_row, name, migration_stage }) => ({
    source_row, name, migration_stage,
  }));
  if (new Set(rows.map(row => row.source_row)).size !== rows.length) {
    throw new Error('Ambiguous source rows');
  }
  return { schema: 'omniqora.portfolio.v1', rows };
}

export function downloadPortfolio(tenantId: string, assets: readonly Source[]) {
  const data = portfolioSnapshot(tenantId, assets);
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'omniqora-portfolio.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
