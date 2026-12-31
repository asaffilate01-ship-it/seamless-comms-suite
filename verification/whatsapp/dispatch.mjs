import postgres from "postgres";
import { connection, Refusal, run } from "./storage.mjs";
const e = process.env;
let client;
try {
  if (
    e.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
    e.GITHUB_REF !== "refs/heads/main" ||
    e.GITHUB_REPOSITORY !== "asaffilate01-ship-it/seamless-comms-suite" ||
    e.GITHUB_RUN_ATTEMPT !== "1" ||
    e.RUNNER_DEBUG === "1"
  )
    throw new Refusal("Manual main run required");
  if (e.MODE === "apply" && (e.CONFIRM !== "APPLY-OMNIQORA-0035" || e.BACKUP_CONFIRMED !== "true"))
    throw new Refusal("Verify recovery point and confirm 0035 first");
  client = postgres(connection(e.LOVABLE_DB_MIGRATION_URL));
  console.log(await run(client, e.MODE));
} catch (err) {
  console.error(
    err instanceof Refusal
      ? err.message
      : "Migration check failed. Inspect authorised database logs privately and recheck before retrying.",
  );
  process.exitCode = 1;
} finally {
  if (client)
    await client.end({ timeout: 3 }).catch(() => {
      process.exitCode = 1;
    });
}
