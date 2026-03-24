import { NextRequest, NextResponse } from "next/server";
import connectDb from "@/lib/db";
import Worklog from "@/lib/models/Worklog";
import {
  listWorklogsSchema,
  upsertWorklogSchema,
} from "@/lib/validation/worklog";

function mapWorklog(doc: {
  _id: unknown;
  logDate: string;
  dailySummary: {
    focus: string;
    risksOrBlockers: string;
    priorityForToday: string;
  };
  featureTasks: unknown[];
  bugTasks: unknown[];
  completedToday: unknown[];
  carryForward: unknown[];
  notes: { decisions: string; technicalNotes: string; followUps: string };
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    _id: String(doc._id),
    logDate: doc.logDate,
    dailySummary: doc.dailySummary,
    featureTasks: doc.featureTasks,
    bugTasks: doc.bugTasks,
    completedToday: doc.completedToday,
    carryForward: doc.carryForward,
    notes: doc.notes,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function GET(request: NextRequest) {
  try {
    await connectDb();

    const { searchParams } = new URL(request.url);
    const query = listWorklogsSchema.parse({
      date: searchParams.get("date") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    if (query.date) {
      const doc = await Worklog.findOne({ logDate: query.date }).lean();
      return NextResponse.json({ worklog: doc ? mapWorklog(doc) : null });
    }

    const docs = await Worklog.find({})
      .sort({ logDate: -1 })
      .limit(query.limit)
      .select({
        logDate: 1,
        featureTasks: 1,
        bugTasks: 1,
        completedToday: 1,
        updatedAt: 1,
      })
      .lean();

    const worklogs = docs.map((doc) => ({
      _id: String(doc._id),
      logDate: doc.logDate,
      featureCount: doc.featureTasks?.length ?? 0,
      bugCount: doc.bugTasks?.length ?? 0,
      completedCount: doc.completedToday?.length ?? 0,
      updatedAt: doc.updatedAt,
    }));

    return NextResponse.json({ worklogs });
  } catch (error) {
    console.error("GET /api/worklogs", error);
    return NextResponse.json(
      { error: "Failed to load worklogs" },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    await connectDb();

    const body = await request.json();
    const input = upsertWorklogSchema.parse(body);

    const doc = await Worklog.findOneAndUpdate(
      { logDate: input.logDate },
      {
        $set: {
          dailySummary: input.dailySummary,
          featureTasks: input.featureTasks,
          bugTasks: input.bugTasks,
          completedToday: input.completedToday,
          carryForward: input.carryForward,
          notes: input.notes,
        },
        $setOnInsert: { logDate: input.logDate },
      },
      { new: true, upsert: true },
    ).lean();

    return NextResponse.json({ message: "Saved", worklog: mapWorklog(doc) });
  } catch (error) {
    console.error("PUT /api/worklogs", error);
    return NextResponse.json(
      { error: "Failed to save worklog" },
      { status: 500 },
    );
  }
}
