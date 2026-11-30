export interface WorkflowFailure {
  repository: string;
  workflow: string;
  job: string;
  branch: string;
  runUrl: string;
}
