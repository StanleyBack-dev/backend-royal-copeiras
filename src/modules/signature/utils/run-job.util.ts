import {
  JOB_TIME_BUDGET_MS,
  MAX_CONSECUTIVE_FAILURES,
  MAX_ITEMS_PER_JOB,
} from "../constants/signature-maintenance.constant";
import {
  JobOutcome,
  JobReport,
} from "../interfaces/signature-maintenance.interface";

/**
 * Takes one item at a time until there is none, the time is over or the
 * provider looks down. Nothing is taken without being worked on, so what is
 * left is still there for the next run.
 */
export async function runJob<T>(
  takeNext: () => Promise<T | null>,
  work: (item: T) => Promise<JobOutcome>,
  deadline = Date.now() + JOB_TIME_BUDGET_MS,
): Promise<JobReport> {
  const report: JobReport = { done: 0, failed: 0, gaveUp: 0 };
  let failuresInARow = 0;

  for (let taken = 0; taken < MAX_ITEMS_PER_JOB; taken += 1) {
    if (Date.now() >= deadline || failuresInARow >= MAX_CONSECUTIVE_FAILURES) {
      break;
    }

    const item = await takeNext();
    if (item === null) {
      break;
    }

    const outcome = await work(item);
    report[outcome] += 1;
    failuresInARow = outcome === "failed" ? failuresInARow + 1 : 0;
  }

  return report;
}
