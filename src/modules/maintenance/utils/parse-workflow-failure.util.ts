import { WorkflowFailure } from "../interfaces/workflow-failure.interface";

const MAX_LENGTH = 120;
const RUN_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+$/;

/** The body becomes an e-mail: short texts and only a link to a GitHub run. */
export function parseWorkflowFailure(body: unknown): WorkflowFailure {
  const source = (body ?? {}) as Record<string, unknown>;
  const text = (key: string) => {
    const value = source[key];
    return typeof value === "string"
      ? value.replace(/\s+/g, " ").trim().slice(0, MAX_LENGTH)
      : "";
  };
  const runUrl = typeof source.runUrl === "string" ? source.runUrl : "";

  return {
    repository: text("repository"),
    workflow: text("workflow"),
    job: text("job"),
    branch: text("branch"),
    runUrl: RUN_URL.test(runUrl) ? runUrl : "",
  };
}
