import { z } from "zod";
import { brands } from "../../../src/modules/connect/service/policy";
type Food = "mealdeck" | "epos";
const code = z.string().regex(/^[a-zA-Z0-9._:-]{1,160}$/);
const item = z.object({
  sku: code,
  name: z
    .string()
    .trim()
    .min(1)
    .max(140)
    .regex(/^[^\r\n<>]+$/),
  pricePence: z.number().int().positive().max(1000000),
  available: z.boolean(),
  customise: z.boolean(),
});
const menu = z.object({
  product: z.enum(["mealdeck", "epos"]),
  scopeId: code,
  revision: code,
  available: z.literal(true),
  checkedAt: z.number().int(),
  items: z.array(item).min(1).max(2500),
});
export type Menu = z.infer<typeof menu>;
export type Basket = {
  version: number;
  menuRevision: string;
  lines: { sku: string; quantity: number }[];
};
export type BasketPort = {
  loadPublicMenu: (scope: string) => Promise<Menu>;
  loadBasket: (session: string) => Promise<Basket>;
  // Compare version and source revision atomically, recheck the SKU and return false on stale input.
  saveBasket: (
    session: string,
    previous: number,
    basket: Basket,
    eventId: string,
  ) => Promise<boolean>;
};
export async function lutonMenu(scopeId: string, request: typeof fetch = fetch): Promise<Menu> {
  const res = await request("https://mealdeck.co.uk/api/public/menu", {
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw Error("Menu unavailable");
  const raw = z
    .object({
      available: z.literal(true),
      checkedAt: z.iso.datetime(),
      items: z.array(
        z.object({
          sku: code,
          name: item.shape.name,
          pricePence: z.number().int().nonnegative(),
          available: z.boolean().optional(),
          options: z.record(z.string(), z.unknown()),
          replacementPricePence: z.number().nullable(),
          promotion: z.unknown().optional(),
        }),
      ),
    })
    .parse(await res.json());
  // A stable catalogue digest avoids invalidating a selection solely because checkedAt moved.
  const items = raw.items
    .filter((i) => i.pricePence > 0)
    .map((i) => ({
      sku: i.sku,
      name: i.name,
      pricePence: i.pricePence,
      available: i.available !== false,
      customise:
        !!i.promotion || i.replacementPricePence !== null || !!Object.keys(i.options).length,
    }));
  const revision = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(items))),
  ).toString("hex");
  return menu.parse({
    product: "mealdeck",
    scopeId,
    revision,
    available: true,
    checkedAt: Date.parse(raw.checkedAt),
    items,
  });
}
export async function basketTurn(
  p: Food,
  scope: string,
  session: string,
  eventId: string,
  text: string,
  source: BasketPort,
) {
  const m = menu.parse(await source.loadPublicMenu(scope));
  if (
    m.product !== p ||
    m.scopeId !== scope ||
    m.checkedAt > Date.now() + 5000 ||
    m.checkedAt <= Date.now() - 60000 ||
    new Set(m.items.map((i) => i.sku)).size !== m.items.length
  )
    throw Error("Refresh the menu");
  const link = brands[p].url;
  const cmd = text.trim().toLowerCase();
  const page = /^menu(?: (\d{1,3}))?$/.exec(cmd);
  const items = m.items.filter((i) => i.available && !i.customise);
  const basket = await source.loadBasket(session);
  if (page) {
    const offset = (Number(page[1] ?? 1) - 1) * 8;
    if (offset < 0 || offset >= items.length) return "Open the full menu at " + link;
    if (basket.menuRevision !== m.revision) {
      if (basket.lines.length) return "The menu has changed. Review your basket at " + link;
      if (
        !(await source.saveBasket(
          session,
          basket.version,
          { version: basket.version + 1, menuRevision: m.revision, lines: [] },
          eventId,
        ))
      )
        throw Error("Reload the basket");
    }
    const rows = items
      .slice(offset, offset + 8)
      .map((i, n) => offset + n + 1 + ". " + i.name + " £" + (i.pricePence / 100).toFixed(2));
    return [
      brands[p].name,
      ...rows,
      "Reply ADD 2 x 1 for one of item 2. Use REMOVE 2 or BASKET.",
      ...(items.length > offset + 8 ? ["More items: MENU " + (offset / 8 + 2)] : []),
      "Full menu, options and allergen information: " + link,
    ].join("\n");
  }
  if (m.revision !== basket.menuRevision) throw Error("Refresh the menu and review the basket");
  const lines = basket.lines.map((l) => ({ ...l }));
  if (cmd !== "basket") {
    const change = /^(add|remove) ([1-9]\d{0,3})(?:\s*x\s*([1-9]\d?))?$/.exec(cmd);
    if (!change || (change[1] === "remove" && change[3]))
      throw Error("Choose a valid menu number and quantity");
    const choice = items[Number(change[2]) - 1];
    if (!choice) throw Error("Item unavailable");
    const index = lines.findIndex((l) => l.sku === choice.sku);
    if (change[1] === "remove") {
      if (index < 0) throw Error("Item absent");
      lines.splice(index, 1);
    } else if (index < 0) lines.push({ sku: choice.sku, quantity: Number(change[3] ?? 1) });
    else lines[index].quantity += Number(change[3] ?? 1);
  }
  if (lines.length > 20) throw Error("Too many selections");
  let total = 0;
  const display = lines.map((l) => {
    const i = items.find((i) => i.sku === l.sku);
    if (!i || !Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > 20)
      throw Error("Recheck quantity or menu");
    total += l.quantity * i.pricePence;
    return l.quantity + " × " + i.name;
  });
  if (
    cmd !== "basket" &&
    !(await source.saveBasket(
      session,
      basket.version,
      { version: basket.version + 1, menuRevision: m.revision, lines },
      eventId,
    ))
  )
    throw Error("Basket changed");
  return lines.length
    ? [
        ...display,
        "Items £" +
          (total / 100).toFixed(2) +
          ". Review the final price, options and collection time before confirming.",
      ].join("\n")
    : "Your basket is empty. Reply MENU.";
}
