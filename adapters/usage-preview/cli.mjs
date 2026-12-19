import { previewUsage } from "./preview.mjs";
try {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > 32 * 1024 * 1024) throw new Error("Input too large");
    chunks.push(chunk);
  }
  console.log(
    JSON.stringify(previewUsage(JSON.parse(Buffer.concat(chunks).toString("utf8"))), null, 2),
  );
} catch (error) {
  console.error(
    error.name === "ZodError" || error.name === "SyntaxError"
      ? "Invalid subscription or usage data"
      : error.message,
  );
  process.exitCode = 1;
}
