// Adapted from Dishbee Menu Studio. Never persist queue, prices or priority alerts.
export const DISPLAY_CACHE_MAX_AGE_MS = 5 * 60_000;
export function cacheTimeValid(
  generatedAt: unknown,
  now = Date.now(),
): boolean {
  if (typeof generatedAt !== "string") return false;
  const age = now - Date.parse(generatedAt);
  return (
    Number.isFinite(age) && age >= -30_000 && age <= DISPLAY_CACHE_MAX_AGE_MS
  );
}
export type Slide = {
  id: string;
  media?: string | null;
  title: string;
  body: string;
  theme: string;
  priority: boolean;
  starts: string;
  ends: string;
};
export type Playlist = {
  brand?: string | null;
  paused?: boolean;
  until?: string;
  generatedAt: string;
  items: Slide[];
};
export function choose(list: Playlist | null, now: number, offline: boolean) {
  if (
    !list ||
    list.paused ||
    (list.until !== undefined && !(Date.parse(list.until) > now)) ||
    !cacheTimeValid(list.generatedAt, now) ||
    !Array.isArray(list.items)
  )
    return null;
  const live = list.items.filter(
    (x) => Date.parse(x.starts) <= now && Date.parse(x.ends) > now,
  );
  const urgent = live.filter((x) => x.priority);
  if (urgent.length && offline) return null;
  const pool = urgent.length ? urgent : live;
  return pool.length ? pool[Math.floor(now / 15000) % pool.length] : null;
}
