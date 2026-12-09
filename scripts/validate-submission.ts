import fs from "node:fs";
import path from "node:path";

const filePath = path.resolve(process.cwd(), "SUBMISSION.md");
const content = fs.readFileSync(filePath, "utf-8");

const fieldRegex = /<!-- FIELD:([a-z0-9_]+)\|min:(\d+)\|max:(\d+) -->\r?\n([\s\S]*?)(?=\r?\n### |\r?\n## |\r?\n---|$)/g;

let match: RegExpExecArray | null;
let count = 0;
let failed = 0;

console.log("Validating SUBMISSION.md official DevFest Sri Lanka 2026 character limits:\n");

while ((match = fieldRegex.exec(content)) !== null) {
  count++;
  const [, name, minStr, maxStr, rawBody] = match;
  const min = Number(minStr);
  const max = Number(maxStr);
  const body = rawBody.trim();
  const len = body.length;
  const ok = len >= min && len <= max;
  const status = ok ? "PASS" : "FAIL";
  console.log(
    `  ${status}  ${name.padEnd(20)} ${String(len).padStart(4)} chars (allowed: ${min}–${max})`
  );
  if (!ok) failed++;
}

console.log(`\nChecked ${count} submission fields: ${count - failed} passed, ${failed} failed.`);
if (count === 0 || failed > 0) {
  process.exit(1);
}
