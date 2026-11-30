/** A job takes no new work after this, well before the platform limit. */
export const JOB_TIME_BUDGET_MS = 30_000;

/** The provider looks down after this many failures in a row: stop insisting. */
export const MAX_CONSECUTIVE_FAILURES = 3;

export const MAX_ITEMS_PER_JOB = 50;

/** About three days of attempts, at the longest delay. */
export const MAX_CANCELLATION_ATTEMPTS = 20;
export const MAX_WEBHOOK_EVENT_ATTEMPTS = 20;
export const MAX_RETRY_DELAY_MINUTES = 240;

/** An envelope just sent is left to the webhooks, and so is one just asked. */
export const RECONCILE_MIN_AGE_MINUTES = 15;
export const RECONCILE_INTERVAL_MINUTES = 60;

/** Well above the lease of whoever may still be sending. */
export const ABANDONED_REQUEST_MINUTES = 30;
export const MAX_ABANDONED_REQUEST_ATTEMPTS = 20;

export const FINISHED_EVENT_RETENTION_DAYS = 30;
export const UNFINISHED_EVENT_RETENTION_DAYS = 90;
