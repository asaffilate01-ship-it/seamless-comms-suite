export const maxMaster = 128 * 1024 * 1024;
export async function reviewFile(
  data: unknown,
  requestId: string,
  source: string,
) {
  if (!data || typeof data !== "object") throw Error();
  const d = data as Record<string, unknown>;
  const file = d["file"];
  if (
    d["requestId"] !== requestId ||
    d["source"] !== source ||
    !["omniqora.learn", "omniqora.ads"].includes(source) ||
    typeof d["job"] !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
      d["job"],
    ) ||
    !(file instanceof Blob) ||
    file.type !== "video/mp4" ||
    file.size < 16 ||
    file.size > maxMaster
  )
    throw Error();
  const bytes = await file.arrayBuffer();
  if (new TextDecoder().decode(bytes.slice(4, 8)) !== "ftyp") throw Error();
  const sha = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
  if (sha !== d["digest"]) throw Error();
  return { file, sha, job: d["job"] };
}
