export const ASSIGNEE_OPTIONS = ["pritam", "sayantan"] as const;
export const URGENCY_OPTIONS = ["U1", "U2", "U3"] as const;
export const STATUS_OPTIONS = [
  "todo",
  "in_progress",
  "completed",
  "blocked",
] as const;
export const BUG_SEVERITY_OPTIONS = ["critical", "major", "minor"] as const;
export const ENTRY_TYPE_OPTIONS = ["feature", "bug", "task"] as const;

export type Assignee = (typeof ASSIGNEE_OPTIONS)[number];
