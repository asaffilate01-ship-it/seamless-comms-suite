// Local ZIP preflight. Never extract executable resources or mount untrusted content.
export async function inspect(file) {
  if (!file || file.size > 32 * 1024 * 1024)
    throw Error("Choose a standard ZIP up to 32 MiB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const u16 = (i) => view.getUint16(i, true),
    u32 = (i) => view.getUint32(i, true);
  const text = (i, n) =>
    new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(i, i + n));
  const check = (x) => {
    if (!x)
      throw Error("Unsupported ZIP, unsafe path or incomplete SCORM manifest.");
  };
  const end = bytes.length - 22;
  check(
    end >= 0 &&
      u32(end) === 0x06054b50 &&
      !u16(end + 20) &&
      !u32(end + 4) &&
      u16(end + 8) === u16(end + 10),
  );
  const n = u16(end + 10),
    start = u32(end + 16);
  check(n > 0 && n <= 5000 && start + u32(end + 12) === end);
  const files = new Set();
  let pos = start,
    manifest,
    total = 0;
  const safe = (s) =>
    s &&
    !/[:\\\x00-\x1f]/.test(s) &&
    !s.startsWith("/") &&
    !s.split("/").some((x) => x === ".." || x === ".");
  for (let i = 0; i < n; i++) {
    check(
      u32(pos) === 0x02014b50 &&
        !(u16(pos + 8) & 1) &&
        [0, 8].includes(u16(pos + 10)),
    );
    const size = u32(pos + 24),
      compressed = u32(pos + 20),
      len = u16(pos + 28);
    total += size;
    const name = text(pos + 46, len);
    check(
      total <= 128 * 1024 * 1024 &&
        safe(name) &&
        safe(decodeURIComponent(name)) &&
        !files.has(name),
    );
    files.add(name);
    if (name === "imsmanifest.xml") {
      const local = u32(pos + 42),
        method = u16(pos + 10);
      check(
        size <= 512 * 1024 &&
          compressed <= 1024 * 1024 &&
          u32(local) === 0x04034b50 &&
          u16(local + 8) === method &&
          text(local + 30, u16(local + 26)) === name,
      );
      const offset = local + 30 + u16(local + 26) + u16(local + 28);
      check(offset + compressed <= start);
      const blob = file.slice(offset, offset + compressed);
      const stream = method
        ? blob.stream().pipeThrough(new DecompressionStream("deflate-raw"))
        : blob.stream();
      const output = new Uint8Array(size);
      let at = 0;
      for await (const chunk of stream) {
        check(at + chunk.length <= size);
        output.set(chunk, at);
        at += chunk.length;
      }
      check(at === size);
      manifest = new TextDecoder("utf-8", { fatal: true }).decode(output);
    }
    pos += 46 + len + u16(pos + 30) + u16(pos + 32);
  }
  check(pos === end && manifest && !/<!DOCTYPE|<!ENTITY/i.test(manifest));
  const xml = new DOMParser().parseFromString(manifest, "application/xml");
  const nodes = (name) => Array.from(xml.getElementsByTagNameNS("*", name));
  check(
    xml.documentElement.localName === "manifest" &&
      !nodes("parsererror").length,
  );
  const version = nodes("schemaversion")[0]?.textContent.trim();
  check(/^1\.2$|^2004(?: (?:[234](?:nd|rd|th) Edition))?$/i.test(version));
  const resources = nodes("resource").filter((r) =>
    Array.from(r.attributes).some(
      (a) =>
        a.localName.toLowerCase() === "scormtype" &&
        a.value.toLowerCase() === "sco",
    ),
  );
  check(resources.length);
  for (const resource of resources) {
    const path = decodeURIComponent(
      (resource.getAttribute("href") || "").split(/[?#]/)[0],
    );
    check(
      safe(path) &&
        files.has(path) &&
        nodes("item").some(
          (item) =>
            item.getAttribute("identifierref") ===
              resource.getAttribute("identifier") &&
            resource.getAttribute("identifier"),
        ),
    );
  }
  return (
    "SCORM " +
    version +
    " · " +
    resources.length +
    " launch resources found in " +
    n +
    " entries. Structural checks only. Nothing uploaded or executed."
  );
}
