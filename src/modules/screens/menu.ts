export type Line = { name: string; pence: number };
export function publicSides(data: unknown, now = Date.now()) {
  if (!data || typeof data !== "object") return null;
  const { available, checkedAt, items } = data as Record<string, unknown>;
  if (
    available !== true ||
    typeof checkedAt !== "string" ||
    !Array.isArray(items)
  )
    return null;
  const at = Date.parse(checkedAt);
  if (!Number.isFinite(at) || at > now + 5000 || at <= now - 60000) return null;
  const lines: Line[] = [];
  for (const i of items) {
    if (
      !i ||
      typeof i.sku !== "string" ||
      !/^loadd-sides-[a-z0-9-]+$/.test(i.sku) ||
      typeof i.name !== "string" ||
      !i.name.trim() ||
      i.name.length > 32 ||
      !Number.isSafeInteger(i.pricePence) ||
      i.pricePence <= 0 ||
      i.pricePence > 9999 ||
      i.replacementPricePence !== null ||
      i.promotion ||
      i.available === false ||
      !i.options ||
      typeof i.options !== "object" ||
      Object.keys(i.options).length
    )
      continue;
    lines.push({ name: i.name, pence: i.pricePence });
    if (lines.length === 4) break;
  }
  return lines.length ? { at, lines } : null;
}
