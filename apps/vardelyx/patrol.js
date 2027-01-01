// The browser never persists an auth session. Each queue belongs to one API origin,
// tenant and account. Keys survive a restart but cannot be exported through Web Crypto.
const utf8 = new TextEncoder();
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, "0")).join("");
const digest = async (text) => hex(await crypto.subtle.digest("SHA-256", utf8.encode(text)));
const uuidPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const outcomes = new Set(["matched", "review", "rejected"]);
export async function openPatrol(origin, t, user) {
  const scope = await digest(JSON.stringify([origin, t, user]));
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open("vx-patrol-" + scope, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("keys");
      req.result.createObjectStore("queue", { keyPath: "id" });
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  function tx(name, write, fn) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(
        name,
        write ? "readwrite" : "readonly",
        write ? { durability: "strict" } : {},
      );
      transaction.onabort = () =>
        reject(transaction.error || new DOMException("Storage aborted", "UnknownError"));
      const req = fn(transaction.objectStore(name));
      transaction.oncomplete = () => resolve(req.result);
    });
  }
  const identity = () => tx("keys", false, (s) => s.get("current"));
  const all = () => tx("queue", false, (s) => s.getAll());
  const exclusive = (fn) => navigator.locks.request("vx:" + scope, fn);
  const params = (id, iv) => ({ name: "AES-GCM", iv, additionalData: utf8.encode(scope + id) });
  async function enrol(register, replace = null) {
    return exclusive(async () => {
      const prior = await identity();
      if ((prior?.device ?? null) !== replace)
        throw Error("Device changed. Reload and sign in again.");
      const aes =
        prior?.aes ??
        (await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
          "encrypt",
          "decrypt",
        ]));
      const { device, secret } = await register({ t });
      const raw = Uint8Array.from(atob(secret), (c) => c.charCodeAt(0));
      const proof = await crypto.subtle.importKey(
        "raw",
        raw,
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
      );
      raw.fill(0);
      await tx("keys", true, (s) => s.put({ device, aes, proof }, "current"));
      return device;
    });
  }
  async function capture({ device, op, cp, method, tag, fix, offline, starts, ends, signal }) {
    const id = crypto.randomUUID();
    const { x, y, acc, stamp } = fix;
    const sampled = Date.parse(stamp);
    const now = Date.now();
    if (
      !(
        now >= starts &&
        now < ends &&
        sampled >= starts &&
        sampled < ends &&
        sampled >= now - 45000 &&
        sampled <= now + 5000 &&
        Number.isFinite(x) &&
        Math.abs(x) <= 90 &&
        Number.isFinite(y) &&
        Math.abs(y) <= 180 &&
        acc > 0 &&
        acc <= 50
      )
    )
      throw Error("Check shift times and request a fresh position accurate to 50 m or better.");
    if (
      !["GPS", "NFC", "QR"].includes(method) ||
      (method === "GPS" ? tag !== null : !uuidPattern.test(tag))
    )
      throw Error("Invalid checkpoint code. Scan a Vardelyx tag.");
    const keys = await identity();
    if (!keys || keys.device !== device) throw Error("Check the approved device.");
    const payload = JSON.stringify({
      v: 1,
      t,
      user,
      device,
      op,
      cp,
      req: id,
      method,
      tag: tag?.toLowerCase() ?? null,
      x,
      y,
      acc,
      stamp,
      offline,
    });
    const mac = hex(await crypto.subtle.sign("HMAC", keys.proof, utf8.encode(payload)));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const box = await crypto.subtle.encrypt(
      params(id, iv),
      keys.aes,
      utf8.encode(JSON.stringify({ payload, mac })),
    );
    signal?.throwIfAborted();
    // Report success only once the IndexedDB transaction commits.
    await tx("queue", true, (s) => s.add({ id, iv, box, added: now, tries: 0, next: 0 }));
    return id;
  }
  async function summary() {
    const rows = await all();
    const held = rows.filter((r) => r.issue).map((r) => ({ id: r.id, issue: r.issue }));
    return {
      pending: rows.length - held.length,
      held,
      oldest: rows.length ? Math.min(...rows.map((r) => r.added)) : null,
    };
  }
  async function flush(send, { force = false, signal } = {}) {
    return exclusive(async () => {
      const keys = await identity(),
        receipts = [];
      const rows = (await all()).sort((a, b) => a.added - b.added);
      for (const row of rows) {
        if (signal?.aborted) break;
        if (!force && (row.issue || row.next > Date.now())) continue;
        const save = () => tx("queue", true, (s) => s.put(row));
        let envelope;
        try {
          const plain = await crypto.subtle.decrypt(params(row.id, row.iv), keys.aes, row.box);
          envelope = JSON.parse(new TextDecoder().decode(plain));
          const claim = JSON.parse(envelope.payload);
          if (
            claim.req !== row.id ||
            claim.user !== user ||
            claim.t !== t ||
            claim.device !== keys.device
          )
            throw Error();
        } catch {
          row.issue =
            "Unreadable or replaced device. Preserve storage and contact your supervisor.";
          await save();
          continue;
        }
        signal?.throwIfAborted();
        let receipt;
        try {
          receipt = await send(envelope);
          if (
            receipt?.req !== row.id ||
            !outcomes.has(receipt.result) ||
            receipt.fingerprint !== (await digest(envelope.payload))
          )
            throw Error("Unconfirmed response");
        } catch (error) {
          if (signal?.aborted) break;
          if (["P0001", "42501", "22P02", "23505", "22008"].includes(error?.code)) {
            row.issue =
              "Server refused the submission. Check device, shift and access before retrying.";
            await save();
            continue;
          }
          row.tries++;
          row.next = Date.now() + Math.min(300000, 2000 * 2 ** Math.min(row.tries, 8));
          await save();
          break;
        }
        // A timeout, partial response or crash before deletion replays the original bytes.
        await tx("queue", true, (s) => s.delete(row.id));
        receipts.push(receipt);
      }
      return receipts;
    });
  }
  if (!navigator.locks) {
    db.close();
    throw Error("Browser locks unavailable");
  }
  return { identity, enrol, capture, summary, flush, close: () => db.close() };
}
