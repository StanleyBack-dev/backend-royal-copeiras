// After a deploy: waits for the new commit to answer at API_URL, then checks
// that it reaches the migrated database.
import { readdirSync } from "node:fs";

const { API_URL, CRON_SECRET, COMMIT_SHA } = process.env;
const ATTEMPTS = Number(process.env.SMOKE_ATTEMPTS ?? 24);
const DELAY_MS = Number(process.env.SMOKE_DELAY_MS ?? 5000);

if (!API_URL) {
  console.log("API_URL not set: skipping.");
  process.exit(0);
}

// "20261204100000-CreateTable.ts" is recorded as "CreateTable20261204100000".
function lastMigration() {
  const [, timestamp, name] = readdirSync("src/database/migrations")
    .sort()
    .at(-1)
    .match(/^([0-9]+)-(.+)[.]ts$/);
  return `${name}${timestamp}`;
}

async function read(path, headers = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    headers,
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`${path} answered ${response.status}`);
  }
  return response.json();
}

async function check() {
  const app = await read("/");
  if (app.commit !== COMMIT_SHA) {
    throw new Error(`answering commit ${app.commit ?? "unknown"}`);
  }
  if (!CRON_SECRET) {
    return `version ${app.version}, database not checked (CRON_SECRET not set)`;
  }

  const health = await read("/internal/health", {
    authorization: `Bearer ${CRON_SECRET}`,
  });
  // Also tells an API pointed at a database other than the one just migrated.
  if (health.lastMigration !== lastMigration()) {
    throw new Error(`database at migration ${health.lastMigration}`);
  }
  return `version ${app.version}, database at ${health.lastMigration}`;
}

for (let attempt = 1; ; attempt += 1) {
  try {
    console.log(`New version is answering: ${await check()}.`);
    break;
  } catch (error) {
    console.log(`Attempt ${attempt}: ${error.message}`);
    if (attempt >= ATTEMPTS) {
      console.error("The new version is not answering as expected.");
      process.exitCode = 1;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
  }
}
