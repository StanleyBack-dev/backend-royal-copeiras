// Every check the master ruleset requires must be a job of the CI workflow:
// a renamed job would leave all pull requests waiting for a result that never
// comes. And every job must be required, or it could fail and still be merged.
import { readFileSync } from "node:fs";

const ruleset = JSON.parse(
  readFileSync(".github/rulesets/master.json", "utf8"),
);
const required = ruleset.rules
  .find((rule) => rule.type === "required_status_checks")
  .parameters.required_status_checks.map((check) => check.context);

const [, jobs] = readFileSync(".github/workflows/ci.yml", "utf8").split(
  /^jobs:$/m,
);
const names = [...jobs.matchAll(/^ {2}[a-z-]+:\n {4}name: (.+)$/gm)].map(
  (match) => match[1],
);

const missing = required.filter((name) => !names.includes(name));
const optional = names.filter((name) => !required.includes(name));
if (missing.length > 0 || optional.length > 0) {
  console.error("master.json and ci.yml disagree:", { missing, optional });
  process.exit(1);
}
console.log(`Required checks: ${required.join(", ")}.`);
