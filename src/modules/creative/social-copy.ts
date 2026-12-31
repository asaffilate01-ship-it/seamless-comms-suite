export const networks = [
  "Facebook",
  "Instagram",
  "TikTok",
  "YouTube",
  "X",
  "LinkedIn",
] as const;
export function captions(
  brief: { objective: string; message: string; call_to_action: string | null },
  day: string,
  disclosures: string[] = [],
) {
  const headline = brief.objective.trim(),
    body = brief.message.trim(),
    action = brief.call_to_action?.trim() || "";
  const blocks = (...parts: string[]) =>
    parts.concat(disclosures).filter(Boolean).join("\n\n");
  const series =
    [
      "Sunday checklist",
      "Monday planning",
      "Tuesday tip",
      "Midweek check",
      "Thursday checklist",
      "Friday focus",
      "Weekend planning",
    ][new Date(day + "T12:00:00Z").getUTCDay()] || "Checklist";
  return [
    blocks(headline, body, action),
    blocks(headline, body, action, "#" + series.replace(" ", "")),
    blocks(headline, action, "#QuickTip"),
    blocks(headline, body, action, "#Shorts"),
    blocks([headline, body, action].filter(Boolean).join(" ")),
    blocks(series + " · " + headline, body, action),
  ].map((caption, i) => ({ channel: networks[i], caption }));
}
export function replySuggestion(text: string) {
  const clean = text
    .toLowerCase()
    .replace(/[.! ]+$/g, "")
    .trim();
  if (/^(thanks|thank you|many thanks|great tip|very helpful)$/.test(clean))
    return "Thank you for taking the time to share that with us.";
  if (/^(hello|hi|hey|good morning|good afternoon)$/.test(clean))
    return "Hello! How can we help? Please keep personal details out of public comments.";
  return "";
}
