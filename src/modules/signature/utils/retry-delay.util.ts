import { MAX_RETRY_DELAY_MINUTES } from "../constants/signature-maintenance.constant";

/** SQL interval that doubles with each attempt. `attempts` is a column name. */
export function retryDelaySql(attempts: string): string {
  return `make_interval(mins => least(power(2, least(${attempts}, 10))::int, ${MAX_RETRY_DELAY_MINUTES}))`;
}
