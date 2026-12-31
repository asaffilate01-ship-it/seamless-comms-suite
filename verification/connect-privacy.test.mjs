import { test } from "node:test";
import assert from "node:assert/strict";
import { legalContent } from "../src/lib/legal-content.ts";
for (const [lang, pack] of Object.entries(legalContent)) {
  test("Connect privacy and operator " + lang, () => {
    const text = JSON.stringify(pack.privacy);
    for (const term of ["ItechLounge Ltd (UK)", "hello@itechlounge.co.uk", "WhatsApp", "313 Brands Ltd", "Stripe", "OmniQora Connect"]) assert.ok(text.includes(term), term);
    assert.doesNotMatch(JSON.stringify([pack.imprint, pack.privacy]), /GmbH|Musterstraße|Example Street|000000|@omniqora.com/);
    assert.equal(pack.privacy.sections.length, 5);
  });
}
