// Run only from the Omniqora server with trusted installed checkouts. Test mode has no live option.
import { createPrivateKey } from "node:crypto";
import { processSource, products, publishReceipt } from "./whatsapp-broker.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
const root = process.env.OQ_WHATSAPP_SOURCE_ROOT;
const persist = process.argv[2] === "--journal";
if (!root || process.argv.length > (persist ? 3 : 2))
  throw Error("Specify a trusted source root. Optional flag --journal.");
if (persist && (!process.env.OQ_WORKER_TEST_ACCESS || !process.env.OQ_WORKER_TEST_SPOOL))
  throw Error("Shared rehearsal is not configured");
const spool = process.env.OQ_WORKER_TEST_SPOOL;
const seen = new Set();
const keys = new Map();
if (persist) {
  await mkdir(spool, { recursive: true, mode: 0o700 });
  for (const product of products) {
    const secret = process.env["OQ_WORKER_TEST_" + product.toUpperCase()];
    if (!secret || seen.has(secret)) throw Error("Unique test signing keys required");
    seen.add(secret);
    keys.set(
      product,
      createPrivateKey({ key: Buffer.from(secret, "base64"), format: "der", type: "pkcs8" }),
    );
  }
}
for (const product of products) {
  try {
    let receipt;
    if (persist) {
      const checkpoint = join(spool, product + ".json");
      try {
        receipt = JSON.parse(await readFile(checkpoint, "utf8"));
      } catch (e) {
        if (e.code !== "ENOENT") throw e;
      }
      if (!receipt) {
        receipt = await processSource(root, product);
        await writeFile(checkpoint, JSON.stringify(receipt), { mode: 0o600, flag: "wx" });
      }
      if (receipt.product !== product || receipt.mode !== "synthetic")
        throw Error("Incorrect checkpoint");
      const send = (op) =>
        publishReceipt(receipt, keys.get(product), process.env.OQ_WORKER_TEST_ACCESS, op);
      const result = await send("record");
      await send("read");
      console.log(product, result.result, "read back · test only");
    } else {
      receipt = await processSource(root, product);
      console.log(product, receipt.stages.join(" / "), "local test only");
    }
  } catch {
    process.exitCode = 1;
    console.error(product, "held · review the original test run before retrying");
  }
}
