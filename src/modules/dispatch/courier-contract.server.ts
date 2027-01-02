type Row = Record<string, unknown>;
function minor(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}

export function courierOffer(data: Row, currency: string, now = Date.now()) {
  const {
    quoteRef,
    priceMinor,
    pricePence,
    pickupEtaMinutes,
    deliveryEtaMinutes,
    expiresAt,
  } = data;
  const price =
    priceMinor === undefined && currency === "GBP" ? pricePence : priceMinor;
  if (
    data.available === false ||
    (data.available !== undefined && data.available !== true) ||
    typeof quoteRef !== "string" ||
    !quoteRef.trim() ||
    quoteRef.length > 200 ||
    !/^[A-Z]{3}$/.test(currency) ||
    (data.currency !== undefined && data.currency !== currency) ||
    (pricePence !== undefined &&
      (currency !== "GBP" || pricePence !== price)) ||
    !minor(price) ||
    !minor(pickupEtaMinutes) ||
    !minor(deliveryEtaMinutes) ||
    deliveryEtaMinutes > 2147483647 ||
    deliveryEtaMinutes < pickupEtaMinutes ||
    typeof expiresAt !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(
      expiresAt,
    ) ||
    !(Date.parse(expiresAt) > now)
  )
    return null;
  return {
    quoteRef: quoteRef.trim(),
    price,
    pickupEta: pickupEtaMinutes,
    deliveryEta: deliveryEtaMinutes,
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

// A provider account cannot independently specify a secret and its destination.
// Bind both to operator-controlled configuration for this exact account.
export function courierConnection(
  account: Row,
  configuredUrl: unknown,
  env: Record<string, string | undefined>,
) {
  const handle = account.credential_handle;
  if (
    typeof handle !== "string" ||
    !/^OQ_COURIER_[A-Z0-9_]+_TOKEN$/.test(handle) ||
    typeof configuredUrl !== "string"
  )
    return null;
  const prefix = handle.slice(0, -6);
  if (
    !account.id ||
    !account.tenant_id ||
    !account.product_key ||
    !account.provider_key ||
    env[prefix + "_ACCOUNT"] !== account.id ||
    env[prefix + "_TENANT"] !== account.tenant_id ||
    env[prefix + "_PRODUCT"] !== account.product_key ||
    env[prefix + "_PROVIDER"] !== account.provider_key
  )
    return null;
  const baseUrl = configuredUrl.replace(/\/$/, "");
  if (!baseUrl || baseUrl !== env[prefix + "_URL"]) return null;
  let target: URL;
  try {
    target = new URL(baseUrl);
  } catch {
    return null;
  }
  if (
    target.protocol !== "https:" ||
    target.username ||
    target.password ||
    target.search ||
    target.hash ||
    target.origin + target.pathname.replace(/\/$/, "") !== baseUrl
  )
    return null;
  const token = env[handle]?.trim();
  return token ? { baseUrl, token } : null;
}

type BrokerRequest = {
  id: string;
  tenant_id: string;
  product_key: string;
  selected_quote_id: string | null;
  status: string;
};
export async function claimBooking(
  db: any,
  req: BrokerRequest,
  quoteId: string,
) {
  if (
    !quoteId ||
    req.selected_quote_id !== quoteId ||
    !["quoted", "selected"].includes(req.status)
  )
    throw Error("Fresh selection required");
  const { data, error } = await db
    .from("delivery_quote_requests")
    .update({ status: "booking", updated_at: new Date().toISOString() })
    .eq("id", req.id)
    .eq("tenant_id", req.tenant_id)
    .eq("product_key", req.product_key)
    .eq("selected_quote_id", quoteId)
    .eq("status", req.status)
    .select("id")
    .maybeSingle();
  if (error || data?.id !== req.id)
    throw Error("Booking already claimed or selection changed");
}
