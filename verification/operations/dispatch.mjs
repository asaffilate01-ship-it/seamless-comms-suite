import postgres from "postgres";
import { connection, Refusal } from "../whatsapp/storage.mjs";
import { authorise, release } from "./release.mjs";

let client;
try {
  const mode = authorise(process.env);
  client = postgres(connection(process.env.LOVABLE_DB_MIGRATION_URL));
  const { before, after } = await release(client, mode);
  console.log(
    mode,
    "verified through",
    String(after - 1).padStart(4, "0"),
    "migrations applied",
    after - before,
  );
} catch (error) {
  console.error(
    error instanceof Refusal
      ? error.message
      : "Operations database check or transaction failed. Verify the ledger before retrying.",
  );
  process.exitCode = 1;
} finally {
  if (client)
    await client.end({ timeout: 5 }).catch(() => {
      process.exitCode = 1;
    });
}
