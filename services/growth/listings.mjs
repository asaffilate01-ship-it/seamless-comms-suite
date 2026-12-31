// Server-only port. A reviewed adapter must use the platform's approved endpoint,
// scope, identity checks and idempotency semantics. Never take a URL from the form.
export async function submitOne({
  tenant,
  host,
  rpc,
  adapters,
  entitled,
  clock = Date.now,
}) {
  const adapter = adapters.get(host);
  if (
    !adapter ||
    adapter.priceMinor !== 0 ||
    adapter.townOnly !== true ||
    adapter.passwordless !== true ||
    adapter.tenant !== tenant ||
    !(await entitled(tenant, host))
  )
    return "disabled";
  const call = (action, job) =>
    rpc("growth_directory_gateway", {
      _tenant: tenant,
      _host: host,
      _op: action,
      _job: job?.id ?? null,
      _version: job?.version ?? null,
    });
  const j = await call("claim");
  if (!j) return "idle";
  let outcome = "uncertain";
  try {
    const { name, domain, category, town, phone, whatsapp, description } =
      j.profile;
    if (
      j.state === "sending" &&
      Date.parse(j.expires) > clock() + 15000 &&
      (await entitled(tenant, host))
    ) {
      const receipt = await adapter.submit(
        {
          idempotencyKey: j.id,
          visibility: "town_only",
          maxCostMinor: 0,
          publicListing: {
            name,
            website: "https://" + domain,
            category,
            town,
            phone,
            whatsapp,
            description,
          },
          privateOwnerEmail: j.mailbox,
        },
        { signal: AbortSignal.timeout(12000) },
      );
      if (
        receipt?.idempotencyKey === j.id &&
        receipt?.chargeMinor === 0 &&
        receipt?.visibility === "town_only" &&
        ["verification", "submitted", "review"].includes(receipt.status)
      )
        outcome = receipt.status;
    }
  } catch {
    /* Never retry an ambiguous external request or log the response. */
  }
  const updated = await call(outcome, j);
  return updated?.state ?? "reconcile";
}

// Only pass a status from an authenticated partner callback after sender,
// audience and event binding checks. A mailbox message never proves publication.
export async function reconcile({ tenant, host, verify, raw, rpc, entitled }) {
  const e = await verify(raw);
  if (
    !e ||
    e.tenant !== tenant ||
    e.host !== host ||
    !["verification_required", "verification_complete"].includes(e.type) ||
    !Number.isSafeInteger(e.version) ||
    !e.id ||
    !(await entitled(tenant, host))
  )
    return "ignored";
  const r = await rpc("growth_directory_gateway", {
    _tenant: tenant,
    _host: host,
    _job: e.id,
    _version: e.version,
    _op: e.type === "verification_required" ? "verification" : "review",
  });
  return r?.state ?? "ignored";
}
