// Local ZIP preflight. Never extract executable resources or mount untrusted content.
export async function readParts(file, select, maxBytes) {
  const parts=new Map();let extracted=0;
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
      throw Error("Invalid ZIP, unsupported path or content above the selected size limit.");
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
    if (select(name)) {
      extracted+=size;check(extracted<=maxBytes);
      const local = u32(pos + 42),
        method = u16(pos + 10);
      check(
        compressed <= maxBytes+1024*1024 &&
          u32(local) === 0x04034b50 &&
          u16(local + 8) === method &&
          text(local + 30, u16(local + 26)) === name,
      );
      const offset = local + 30 + u16(local + 26) + u16(local + 28);
      check(offset + compressed <= start);
      const blob = new Blob([bytes.subarray(offset,offset+compressed)]);
      const stream = method
        ? blob.stream().pipeThrough(new DecompressionStream("deflate-raw"))
        : blob.stream();
      const output = new Uint8Array(size);
      let at = 0;
      const reader=stream.getReader();
      while(true){
        const {done,value:chunk}=await reader.read();if(done)break;
        check(at + chunk.length <= size);
        output.set(chunk, at);
        at += chunk.length;
      }
      check(at === size);
      let crc=-1;
      for(const octet of output){
        crc^=octet;
        for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
      }
      check(((~crc)>>>0)===u32(pos+16));
      parts.set(name,new TextDecoder("utf-8", { fatal: true }).decode(output));
    }
    pos += 46 + len + u16(pos + 30) + u16(pos + 32);
  }
  check(pos===end);
  return {parts,files,n,safe,check};
}
export async function inspect(file) {
  const {parts,files,n,safe,check}=await readParts(file,name=>name==="imsmanifest.xml",512*1024);
  const manifest=parts.get("imsmanifest.xml");
  check(manifest && !/<!DOCTYPE|<!ENTITY/i.test(manifest));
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
  const refs = new Set(
    nodes("item").map((x) => x.getAttribute("identifierref")),
  );
  for (const resource of resources) {
    const path = decodeURIComponent(
      (resource.getAttribute("href") || "").split(/[?#]/)[0],
    );
    check(
      safe(path) &&
        files.has(path) &&
        resource.getAttribute("identifier") &&
        refs.has(resource.getAttribute("identifier")),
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
