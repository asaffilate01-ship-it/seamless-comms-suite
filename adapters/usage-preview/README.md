# Usage reconciliation

Run `node adapters/usage-preview/cli.mjs < input.json` in a trusted server environment. Supply a subscription and an array of single-tenant, single-product usage_events rows. Use an authorised export without personal metadata. The test file has a synthetic example.

Supply explicit provider period boundaries in ISO format, including the time zone. Start is inclusive and end is exclusive. Split a trial from a paid period before running. Provide a base fee for that period and one rate per service, metric and unit. Export quantity as decimal text to preserve PostgreSQL precision. Prices are integer minor units in one currency. For fractional price rates, use a larger agreed billing unit with an agreed integer price or leave the rate unconfigured until a pricing policy is agreed.

The preview reports duplicates, out-of-period events, consumption, allowance overages and limit flags. It rounds half up once per meter after aggregation. Limit flags require review. It does not enforce limits or account for tax, discounts, adjustments, or proration. Never issue an invoice or payment from this output. Usage rows still require reconciliation with trusted provider evidence.
