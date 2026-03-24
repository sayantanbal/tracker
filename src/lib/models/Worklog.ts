import mongoose, { Document, Model, Schema, models } from "mongoose";
import {
  ASSIGNEE_OPTIONS,
  BUG_SEVERITY_OPTIONS,
  ENTRY_TYPE_OPTIONS,
  STATUS_OPTIONS,
  URGENCY_OPTIONS,
  type Assignee,
} from "@/lib/worklog-options";

type FeatureTask = {
  id: string;
  title: string;
  urgency: (typeof URGENCY_OPTIONS)[number];
  assignedTo: Assignee | "";
  status: (typeof STATUS_OPTIONS)[number];
  eta: string;
  dependencies: string;
  notes: string;
};

type BugTask = {
  id: string;
  title: string;
  severity: (typeof BUG_SEVERITY_OPTIONS)[number];
  urgency: (typeof URGENCY_OPTIONS)[number];
  assignedTo: Assignee | "";
  status: (typeof STATUS_OPTIONS)[number];
  reproSteps: string;
  rootCause: string;
  fixPlan: string;
  notes: string;
};

type CompletedItem = {
  id: string;
  type: (typeof ENTRY_TYPE_OPTIONS)[number];
  title: string;
  completedBy: Assignee | "";
  time: string;
  reference: string;
  remarks: string;
};

type CarryForwardItem = {
  id: string;
  type: (typeof ENTRY_TYPE_OPTIONS)[number];
  title: string;
  reason: string;
  nextAction: string;
  newEta: string;
  owner: Assignee | "";
};

export interface IWorklog extends Document {
  logDate: string;
  dailySummary: {
    focus: string;
    risksOrBlockers: string;
    priorityForToday: string;
  };
  featureTasks: FeatureTask[];
  bugTasks: BugTask[];
  completedToday: CompletedItem[];
  carryForward: CarryForwardItem[];
  notes: {
    decisions: string;
    technicalNotes: string;
    followUps: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const assigneeValues = [...ASSIGNEE_OPTIONS, ""];

const featureSchema = new Schema<FeatureTask>(
  {
    id: { type: String, required: true, trim: true },
    title: { type: String, default: "", trim: true },
    urgency: { type: String, enum: URGENCY_OPTIONS, required: true },
    assignedTo: { type: String, enum: assigneeValues, default: "" },
    status: { type: String, enum: STATUS_OPTIONS, required: true },
    eta: { type: String, default: "", trim: true },
    dependencies: { type: String, default: "", trim: true },
    notes: { type: String, default: "", trim: true },
  },
  { _id: false },
);

const bugSchema = new Schema<BugTask>(
  {
    id: { type: String, required: true, trim: true },
    title: { type: String, default: "", trim: true },
    severity: { type: String, enum: BUG_SEVERITY_OPTIONS, required: true },
    urgency: { type: String, enum: URGENCY_OPTIONS, required: true },
    assignedTo: { type: String, enum: assigneeValues, default: "" },
    status: { type: String, enum: STATUS_OPTIONS, required: true },
    reproSteps: { type: String, default: "", trim: true },
    rootCause: { type: String, default: "", trim: true },
    fixPlan: { type: String, default: "", trim: true },
    notes: { type: String, default: "", trim: true },
  },
  { _id: false },
);

const completedSchema = new Schema<CompletedItem>(
  {
    id: { type: String, required: true, trim: true },
    type: { type: String, enum: ENTRY_TYPE_OPTIONS, required: true },
    title: { type: String, default: "", trim: true },
    completedBy: { type: String, enum: assigneeValues, default: "" },
    time: { type: String, default: "", trim: true },
    reference: { type: String, default: "", trim: true },
    remarks: { type: String, default: "", trim: true },
  },
  { _id: false },
);

const carrySchema = new Schema<CarryForwardItem>(
  {
    id: { type: String, required: true, trim: true },
    type: { type: String, enum: ENTRY_TYPE_OPTIONS, required: true },
    title: { type: String, default: "", trim: true },
    reason: { type: String, default: "", trim: true },
    nextAction: { type: String, default: "", trim: true },
    newEta: { type: String, default: "", trim: true },
    owner: { type: String, enum: assigneeValues, default: "" },
  },
  { _id: false },
);

const WorklogSchema = new Schema<IWorklog>(
  {
    logDate: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    dailySummary: {
      focus: { type: String, default: "", trim: true },
      risksOrBlockers: { type: String, default: "", trim: true },
      priorityForToday: { type: String, default: "", trim: true },
    },
    featureTasks: { type: [featureSchema], default: [] },
    bugTasks: { type: [bugSchema], default: [] },
    completedToday: { type: [completedSchema], default: [] },
    carryForward: { type: [carrySchema], default: [] },
    notes: {
      decisions: { type: String, default: "", trim: true },
      technicalNotes: { type: String, default: "", trim: true },
      followUps: { type: String, default: "", trim: true },
    },
  },
  { timestamps: true, collection: "internal_dev_worklogs" },
);

WorklogSchema.index({ logDate: 1 }, { unique: true, background: true });
WorklogSchema.index({ updatedAt: -1 }, { background: true });

const Worklog: Model<IWorklog> =
  models.TrackerWorklog ||
  mongoose.model<IWorklog>("TrackerWorklog", WorklogSchema);

export default Worklog;
