export type JobOutcome = "done" | "failed" | "gaveUp";

/** Counts only: these reports end up in public workflow logs. */
export interface JobReport {
  done: number;
  failed: number;
  /** Needs a person: no further attempt will be made. */
  gaveUp: number;
}

export interface SignatureReconciliationReport {
  cancellations: JobReport;
  webhookEvents: JobReport;
  abandonedRequests: JobReport;
  envelopes: JobReport;
}
