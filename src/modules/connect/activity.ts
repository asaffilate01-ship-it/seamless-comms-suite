type Activity = { state: string | null; oldest: string };
export function reviewReason(row: Activity, now: number): string | null {
  if (row.state === "uncertain")
    return "Delivery unconfirmed. Check provider history before retrying.";
  if (row.state === "blocked") return "Blocked. Check the sender and permissions.";
  if (row.state === "failed") return "Failed. Review provider history before retrying.";
  if (row.state === "processing") {
    const oldest = Date.parse(row.oldest);
    if (!Number.isFinite(oldest) || oldest > now) return "Check the activity timestamp.";
    if (now - oldest >= 900000) return "Processing for at least 15 minutes. Check worker history.";
  }
  return null;
}
