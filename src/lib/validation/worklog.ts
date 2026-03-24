import { z } from "zod";
import {
  ASSIGNEE_OPTIONS,
  BUG_SEVERITY_OPTIONS,
  ENTRY_TYPE_OPTIONS,
  STATUS_OPTIONS,
  URGENCY_OPTIONS,
} from "@/lib/worklog-options";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const assigneeValues = [...ASSIGNEE_OPTIONS, ""] as const;

const text = (max: number) =>
  z.string().trim().max(max, `Must be at most ${max} chars`).default("");

const idSchema = z.string().trim().min(1).max(40);

const featureSchema = z.object({
  id: idSchema,
  title: text(220),
  urgency: z.enum(URGENCY_OPTIONS),
  assignedTo: z.enum(assigneeValues),
  status: z.enum(STATUS_OPTIONS),
  eta: text(60),
  dependencies: text(300),
  notes: text(1000),
});

const bugSchema = z.object({
  id: idSchema,
  title: text(220),
  severity: z.enum(BUG_SEVERITY_OPTIONS),
  urgency: z.enum(URGENCY_OPTIONS),
  assignedTo: z.enum(assigneeValues),
  status: z.enum(STATUS_OPTIONS),
  reproSteps: text(1000),
  rootCause: text(1000),
  fixPlan: text(1000),
  notes: text(1000),
});

const completedSchema = z.object({
  id: idSchema,
  type: z.enum(ENTRY_TYPE_OPTIONS),
  title: text(220),
  completedBy: z.enum(assigneeValues),
  time: text(50),
  reference: text(300),
  remarks: text(1000),
});

const carrySchema = z.object({
  id: idSchema,
  type: z.enum(ENTRY_TYPE_OPTIONS),
  title: text(220),
  reason: text(1000),
  nextAction: text(1000),
  newEta: text(50),
  owner: z.enum(assigneeValues),
});

export const upsertWorklogSchema = z.object({
  logDate: z.string().trim().regex(dateRegex, "Date must be YYYY-MM-DD"),
  dailySummary: z.object({
    focus: text(1000),
    risksOrBlockers: text(1000),
    priorityForToday: text(1000),
  }),
  featureTasks: z.array(featureSchema).max(200).default([]),
  bugTasks: z.array(bugSchema).max(200).default([]),
  completedToday: z.array(completedSchema).max(200).default([]),
  carryForward: z.array(carrySchema).max(200).default([]),
  notes: z.object({
    decisions: text(2000),
    technicalNotes: text(2000),
    followUps: text(2000),
  }),
});

export const listWorklogsSchema = z.object({
  date: z.string().trim().regex(dateRegex).optional(),
  limit: z.coerce.number().int().min(1).max(120).optional().default(30),
});

export type UpsertWorklogInput = z.infer<typeof upsertWorklogSchema>;
export type ListWorklogsInput = z.infer<typeof listWorklogsSchema>;
