import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { inventory, Refusal } from "../whatsapp/storage.mjs";

const options = {
  migrationsFolder: fileURLToPath(
    new URL("../../drizzle/migrations/", import.meta.url),
  ),
};
const contract = readFileSync(
  new URL("./activation-check.sql", import.meta.url),
  "utf8",
);
function requireMatch(ok, reason) {
  if (!ok) throw new Refusal(reason);
}

export function authorise(env) {
  requireMatch(
    env.GITHUB_REPOSITORY === "asaffilate01-ship-it/seamless-comms-suite" &&
      env.GITHUB_REF === "refs/heads/main" &&
      env.GITHUB_EVENT_NAME === "workflow_dispatch" &&
      env.GITHUB_RUN_ATTEMPT === "1",
    "Manual first run on Omniqora main required",
  );
  requireMatch(
    env.MODE === "check" ||
      (env.MODE === "apply" &&
        env.BACKUP_CONFIRMED === "true" &&
        env.CONFIRM === "APPLY-OMNIQORA-0040-0041"),
    "Confirm the current recovery point and release scope",
  );
  return env.MODE;
}

async function inspect(tx, source) {
  const rows = await tx.execute(
    sql`select hash,created_at from drizzle.__drizzle_migrations order by created_at`,
  );
  const n = rows.length;
  requireMatch(
    n >= 40 &&
      n <= 42 &&
      rows.every(
        (r, i) =>
          r.hash === source[i][0] &&
          String(r.created_at) === String(source[i][1]),
      ),
    "Unexpected migration history",
  );
  const results = await tx.execute(sql.raw(contract));
  const expected = new Map([["0031:restricted", 3]]);
  for (const [stage, count] of [
    ["0040", 12],
    ["0041", 4],
  ]) {
    if (n > Number(stage)) {
      expected.set(stage + ":restricted", count);
      expected.set(stage + ":authenticated only among client roles", 1);
    } else expected.set(stage + ":missing", count + 1);
  }
  for (const row of results) {
    const key = row.stage + ":" + row.result;
    requireMatch(
      expected.get(key) === Number(row.objects),
      "Unexpected operations objects or client permissions",
    );
    expected.delete(key);
  }
  requireMatch(!expected.size, "Incomplete operations checks");
  return n;
}

export async function release(client, mode) {
  requireMatch(["check", "apply"].includes(mode), "Unknown mode");
  const files = readMigrationFiles(options);
  const source = inventory();
  requireMatch(
    source.length === 42 &&
      files.length === 42 &&
      files.every(
        (m, i) => m.hash === source[i][0] && m.folderMillis === source[i][1],
      ),
    "Operations release scope changed",
  );
  return drizzle(client).transaction(async (tx) => {
    if (mode === "check")
      await tx.execute(
        sql`set transaction isolation level repeatable read, read only`,
      );
    await tx.execute(sql`set local lock_timeout='4s'`);
    await tx.execute(sql`set local statement_timeout='30s'`);
    await tx.execute(sql`set local search_path=pg_catalog,public,pg_temp`);
    if (mode === "apply")
      await tx.execute(
        sql`lock table drizzle.__drizzle_migrations in exclusive mode`,
      );
    const before = await inspect(tx, source);
    if (mode === "check" || before === 42) return { before, after: before };
    // Nested Drizzle migration uses a savepoint. Failed postconditions roll back the ledger and all DDL.
    await tx.dialect.migrate(
      files.slice(before, 42),
      {
        execute: (q) => tx.execute(q),
        all: (q) => tx.execute(q),
        transaction: (fn) => tx.transaction(fn),
      },
      options,
    );
    const after = await inspect(tx, source);
    requireMatch(after === 42, "Incomplete operations ledger");
    return { before, after };
  });
}
