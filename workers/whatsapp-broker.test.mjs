import { test } from "node:test";
import { generateKeyPairSync, verify } from "node:crypto";
import assert from "node:assert/strict";
import { processSource, products, envelope, publishReceipt, endpoint } from "./whatsapp-broker.mjs";
const root = process.env.OQ_WHATSAPP_SOURCE_ROOT;
const pair = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
test("unknown or active sources cannot issue receipts", async () => {
  await assert.rejects(processSource(".", "other"));
  assert.throws(() => envelope({ mode: "live", product: "mealdeck" }, pair.privateKey));
});
if (root)
  for (const product of products)
    test(product + " source worker to authenticated journal", async () => {
      const receipt = await processSource(root, product);
      assert.throws(() => envelope({ ...receipt, stages: ["checkout"] }, pair.privateKey));
      assert.throws(() => envelope({ ...receipt, run: "invalid" }, pair.privateKey));
      const transport = async (url, opts) => {
        assert.equal(url, endpoint);
        assert.equal(opts.redirect, "error");
        assert.equal(opts.credentials, "omit");
        const signature = Buffer.from(opts.headers["X-Worker-Signature"], "base64url");
        const valid = (body) =>
          verify(
            "sha256",
            Buffer.from(body),
            { key: pair.publicKey, dsaEncoding: "ieee-p1363" },
            signature,
          );
        assert.ok(valid(opts.body));
        assert.ok(!valid(opts.body + " "));
        assert.doesNotMatch(
          opts.body,
          /447700|Example Road|phone|https:|customer|test@|51\.12111|milkcake|transfer money/,
        );
        return Response.json({ ...receipt, live: false, result: "stored" });
      };
      await publishReceipt(receipt, pair.privateKey, "test", "record", transport);
      await assert.rejects(
        publishReceipt(receipt, pair.privateKey, "test", "record", async () =>
          Response.json({ ...receipt, live: true, result: "stored" }),
        ),
      );
      assert.equal(receipt.stages.at(-1), "stopped");
      if (product === "fastremit") assert.deepEqual(receipt.stages, ["enquiry", "stopped"]);
    });
