export function areaPrefix(value: string) {
  const match = /^([A-Z]{1,2})(?:\d[A-Z\d]?(?:\s*\d[A-Z]{2})?)?$/.exec(
    value.trim().toUpperCase(),
  );
  return match?.[1] ?? "";
}

export function inCoverage(areas: string[] | undefined, gb: boolean) {
  return !gb || !areas || areas.some((code) => code !== "BT");
}

export function directoryHost(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/$/, "");
}

export function directoryChoices(
  domains: string[],
  index: Record<string, string[]>,
  gb: boolean,
  area: string,
  used: string[],
) {
  const taken = new Set(used.map(directoryHost));
  return domains.filter(
    (h) =>
      !taken.has(directoryHost(h)) &&
      inCoverage(index[h], gb) &&
      (!area || index[h]?.includes(area)),
  );
}

export function publicPage(host: string, url: string | null) {
  if (
    !url ||
    url.length > 400 ||
    url.includes("..") ||
    !/^https:\/\/[a-z0-9.-]+\/[A-Za-z0-9_./-]+$/.test(url)
  )
    return false;
  const domain = url.split("/")[2];
  return domain === host || domain.endsWith("." + host);
}
