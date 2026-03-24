"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ASSIGNEE_OPTIONS,
  BUG_SEVERITY_OPTIONS,
  ENTRY_TYPE_OPTIONS,
  STATUS_OPTIONS,
  URGENCY_OPTIONS,
} from "@/lib/worklog-options";

type Assignee = (typeof ASSIGNEE_OPTIONS)[number] | "";
type Urgency = (typeof URGENCY_OPTIONS)[number];
type Status = (typeof STATUS_OPTIONS)[number];
type Severity = (typeof BUG_SEVERITY_OPTIONS)[number];
type EntryType = (typeof ENTRY_TYPE_OPTIONS)[number];

type FeatureTask = {
  id: string;
  title: string;
  urgency: Urgency;
  assignedTo: Assignee;
  status: Status;
  eta: string;
  dependencies: string;
  notes: string;
};

type BugTask = {
  id: string;
  title: string;
  severity: Severity;
  urgency: Urgency;
  assignedTo: Assignee;
  status: Status;
  reproSteps: string;
  rootCause: string;
  fixPlan: string;
  notes: string;
};

type CompletedItem = {
  id: string;
  type: EntryType;
  title: string;
  completedBy: Assignee;
  time: string;
  reference: string;
  remarks: string;
};

type CarryForwardItem = {
  id: string;
  type: EntryType;
  title: string;
  reason: string;
  nextAction: string;
  newEta: string;
  owner: Assignee;
};

type Worklog = {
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
};

type WorklogSummary = {
  _id: string;
  logDate: string;
  featureCount: number;
  bugCount: number;
  completedCount: number;
};

const assigneeOptions: Assignee[] = ["", ...ASSIGNEE_OPTIONS];

const card: React.CSSProperties = {
  background: "rgba(255,255,255,0.85)",
  border: "1px solid #cbd5e1",
  borderRadius: 16,
  padding: 16,
  boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
};

const tableCell: React.CSSProperties = {
  borderTop: "1px solid #e2e8f0",
  padding: 8,
  verticalAlign: "top",
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function newEmpty(date: string): Worklog {
  return {
    logDate: date,
    dailySummary: { focus: "", risksOrBlockers: "", priorityForToday: "" },
    featureTasks: [],
    bugTasks: [],
    completedToday: [],
    carryForward: [],
    notes: { decisions: "", technicalNotes: "", followUps: "" },
  };
}

function nextId(prefix: string, ids: string[]) {
  const max = ids.reduce((acc, id) => {
    const m = id.match(/(\d+)$/);
    return Math.max(acc, m ? Number(m[1]) : 0);
  }, 0);
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}

function Field(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} style={{ width: "100%", padding: 6, borderRadius: 8, border: "1px solid #cbd5e1" }} />;
}

function Area(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} style={{ width: "100%", padding: 8, borderRadius: 8, border: "1px solid #cbd5e1" }} />;
}

function Pick({
  value,
  values,
  onChange,
}: {
  value: string;
  values: readonly string[];
  onChange: (v: string) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{ width: "100%", padding: 6, borderRadius: 8, border: "1px solid #cbd5e1" }}
    >
      {values.map((v) => (
        <option key={v || "unassigned"} value={v}>
          {v || "unassigned"}
        </option>
      ))}
    </select>
  );
}

export default function Page() {
  const [date, setDate] = useState(today());
  const [worklog, setWorklog] = useState<Worklog>(newEmpty(today()));
  const [recent, setRecent] = useState<WorklogSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const loadRecent = useCallback(async () => {
    const res = await fetch("/api/worklogs?limit=40", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Failed loading list");
    setRecent(data.worklogs || []);
  }, []);

  const loadByDate = useCallback(async (d: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/worklogs?date=${d}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed loading worklog");
      setWorklog(data.worklog || newEmpty(d));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    Promise.all([loadRecent(), loadByDate(date)]).catch((e: Error) => setMessage(e.message));
  }, [date, loadByDate, loadRecent]);

  const save = async () => {
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/worklogs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...worklog, logDate: date }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to save");
      setMessage("Saved successfully");
      await loadRecent();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const assignmentRows = useMemo(() => {
    const map = new Map<string, { person: string; f: string[]; b: string[]; total: number; inProgress: number; completed: number; blocked: number }>();
    const ensure = (p: Assignee) => {
      if (!p) return null;
      if (!map.has(p)) {
        map.set(p, { person: p, f: [], b: [], total: 0, inProgress: 0, completed: 0, blocked: 0 });
      }
      return map.get(p)!;
    };

    for (const item of worklog.featureTasks) {
      const row = ensure(item.assignedTo);
      if (!row) continue;
      row.f.push(item.id);
      row.total += 1;
      if (item.status === "in_progress") row.inProgress += 1;
      if (item.status === "completed") row.completed += 1;
      if (item.status === "blocked") row.blocked += 1;
    }

    for (const item of worklog.bugTasks) {
      const row = ensure(item.assignedTo);
      if (!row) continue;
      row.b.push(item.id);
      row.total += 1;
      if (item.status === "in_progress") row.inProgress += 1;
      if (item.status === "completed") row.completed += 1;
      if (item.status === "blocked") row.blocked += 1;
    }

    return Array.from(map.values());
  }, [worklog.bugTasks, worklog.featureTasks]);

  if (loading) {
    return <main style={{ padding: 24 }}>Loading...</main>;
  }

  return (
    <main style={{ maxWidth: 1600, margin: "0 auto", padding: 20, display: "grid", gap: 16 }}>
      <header style={card}>
        <h1 style={{ margin: 0 }}>AOTF Internal Dev Tracker</h1>
        <p style={{ marginTop: 6, color: "#334155" }}>Standalone tool in tracker folder. No auth. Assignees are limited to pritam and sayantan.</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          <Field type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <button onClick={() => setWorklog(newEmpty(date))}>New Blank Sheet</button>
          <button onClick={save} disabled={saving}>{saving ? "Saving..." : "Save"}</button>
        </div>
        {message ? <p style={{ color: "#0f766e", marginTop: 10 }}>{message}</p> : null}
      </header>

      <section style={{ display: "grid", gap: 16, gridTemplateColumns: "260px 1fr" }}>
        <aside style={card}>
          <h3 style={{ marginTop: 0 }}>Recent Dates</h3>
          <div style={{ display: "grid", gap: 8 }}>
            {recent.map((r) => (
              <button key={r._id} onClick={() => setDate(r.logDate)} style={{ textAlign: "left", padding: 8, borderRadius: 10, border: "1px solid #cbd5e1" }}>
                <div>{r.logDate}</div>
                <small>F {r.featureCount} | B {r.bugCount} | C {r.completedCount}</small>
              </button>
            ))}
          </div>
        </aside>

        <div style={{ display: "grid", gap: 16 }}>
          <section style={card}>
            <h3 style={{ marginTop: 0 }}>Daily Summary</h3>
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
              <Area rows={4} placeholder="Focus" value={worklog.dailySummary.focus} onChange={(e) => setWorklog((p) => ({ ...p, dailySummary: { ...p.dailySummary, focus: e.target.value } }))} />
              <Area rows={4} placeholder="Risks / Blockers" value={worklog.dailySummary.risksOrBlockers} onChange={(e) => setWorklog((p) => ({ ...p, dailySummary: { ...p.dailySummary, risksOrBlockers: e.target.value } }))} />
              <Area rows={4} placeholder="Priority for today" value={worklog.dailySummary.priorityForToday} onChange={(e) => setWorklog((p) => ({ ...p, dailySummary: { ...p.dailySummary, priorityForToday: e.target.value } }))} />
            </div>
          </section>

          <section style={card}>
            <h3 style={{ marginTop: 0 }}>Feature Tasks</h3>
            <button
              onClick={() =>
                setWorklog((p) => ({
                  ...p,
                  featureTasks: [
                    ...p.featureTasks,
                    { id: nextId("F", p.featureTasks.map((x) => x.id)), title: "", urgency: "U2", assignedTo: "", status: "todo", eta: "", dependencies: "", notes: "" },
                  ],
                }))
              }
            >
              Add Feature
            </button>
            <div style={{ overflowX: "auto", marginTop: 10 }}>
              <table style={{ minWidth: 1000, width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#e2e8f0" }}>
                    <th>ID</th><th>Feature</th><th>Urgency</th><th>Assigned</th><th>Status</th><th>ETA</th><th>Dependencies</th><th>Notes</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {worklog.featureTasks.map((item, index) => (
                    <tr key={`${item.id}-${index}`}>
                      <td style={tableCell}><Field value={item.id} onChange={(e) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, id: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.title} onChange={(e) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, title: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Pick value={item.urgency} values={URGENCY_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, urgency: v as Urgency } : x) }))} /></td>
                      <td style={tableCell}><Pick value={item.assignedTo} values={assigneeOptions} onChange={(v) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, assignedTo: v as Assignee } : x) }))} /></td>
                      <td style={tableCell}><Pick value={item.status} values={STATUS_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, status: v as Status } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.eta} onChange={(e) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, eta: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.dependencies} onChange={(e) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, dependencies: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.notes} onChange={(e) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, notes: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><button onClick={() => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.filter((_, i) => i !== index) }))}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section style={card}>
            <h3 style={{ marginTop: 0 }}>Bug Tasks</h3>
            <button
              onClick={() =>
                setWorklog((p) => ({
                  ...p,
                  bugTasks: [
                    ...p.bugTasks,
                    { id: nextId("B", p.bugTasks.map((x) => x.id)), title: "", severity: "major", urgency: "U2", assignedTo: "", status: "todo", reproSteps: "", rootCause: "", fixPlan: "", notes: "" },
                  ],
                }))
              }
            >
              Add Bug
            </button>
            <div style={{ overflowX: "auto", marginTop: 10 }}>
              <table style={{ minWidth: 1200, width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#e2e8f0" }}>
                    <th>ID</th><th>Bug</th><th>Severity</th><th>Urgency</th><th>Assigned</th><th>Status</th><th>Repro</th><th>Root Cause</th><th>Fix Plan</th><th>Notes</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {worklog.bugTasks.map((item, index) => (
                    <tr key={`${item.id}-${index}`}>
                      <td style={tableCell}><Field value={item.id} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, id: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.title} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, title: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Pick value={item.severity} values={BUG_SEVERITY_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, severity: v as Severity } : x) }))} /></td>
                      <td style={tableCell}><Pick value={item.urgency} values={URGENCY_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, urgency: v as Urgency } : x) }))} /></td>
                      <td style={tableCell}><Pick value={item.assignedTo} values={assigneeOptions} onChange={(v) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, assignedTo: v as Assignee } : x) }))} /></td>
                      <td style={tableCell}><Pick value={item.status} values={STATUS_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, status: v as Status } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.reproSteps} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, reproSteps: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.rootCause} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, rootCause: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.fixPlan} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, fixPlan: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.notes} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, notes: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><button onClick={() => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.filter((_, i) => i !== index) }))}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section style={card}>
            <h3 style={{ marginTop: 0 }}>Assignment Board (Auto)</h3>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#e2e8f0" }}>
                  <th>Person</th><th>Feature IDs</th><th>Bug IDs</th><th>Total</th><th>In Progress</th><th>Completed</th><th>Blocked</th>
                </tr>
              </thead>
              <tbody>
                {assignmentRows.map((row) => (
                  <tr key={row.person}>
                    <td style={tableCell}>{row.person}</td>
                    <td style={tableCell}>{row.f.join(", ") || "-"}</td>
                    <td style={tableCell}>{row.b.join(", ") || "-"}</td>
                    <td style={tableCell}>{row.total}</td>
                    <td style={tableCell}>{row.inProgress}</td>
                    <td style={tableCell}>{row.completed}</td>
                    <td style={tableCell}>{row.blocked}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section style={card}>
            <h3 style={{ marginTop: 0 }}>Completed Today</h3>
            <button
              onClick={() =>
                setWorklog((p) => ({
                  ...p,
                  completedToday: [
                    ...p.completedToday,
                    { id: nextId("C", p.completedToday.map((x) => x.id)), type: "task", title: "", completedBy: "", time: "", reference: "", remarks: "" },
                  ],
                }))
              }
            >
              Add Completed Item
            </button>
            <div style={{ overflowX: "auto", marginTop: 10 }}>
              <table style={{ minWidth: 980, width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#e2e8f0" }}>
                    <th>ID</th><th>Type</th><th>Title</th><th>Completed By</th><th>Time</th><th>Reference</th><th>Remarks</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {worklog.completedToday.map((item, index) => (
                    <tr key={`${item.id}-${index}`}>
                      <td style={tableCell}><Field value={item.id} onChange={(e) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, id: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Pick value={item.type} values={ENTRY_TYPE_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, type: v as EntryType } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.title} onChange={(e) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, title: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Pick value={item.completedBy} values={assigneeOptions} onChange={(v) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, completedBy: v as Assignee } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.time} onChange={(e) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, time: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.reference} onChange={(e) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, reference: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.remarks} onChange={(e) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, remarks: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><button onClick={() => setWorklog((p) => ({ ...p, completedToday: p.completedToday.filter((_, i) => i !== index) }))}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section style={card}>
            <h3 style={{ marginTop: 0 }}>Carry Forward</h3>
            <button
              onClick={() =>
                setWorklog((p) => ({
                  ...p,
                  carryForward: [
                    ...p.carryForward,
                    { id: nextId("CF", p.carryForward.map((x) => x.id)), type: "task", title: "", reason: "", nextAction: "", newEta: "", owner: "" },
                  ],
                }))
              }
            >
              Add Carry Forward
            </button>
            <div style={{ overflowX: "auto", marginTop: 10 }}>
              <table style={{ minWidth: 980, width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#e2e8f0" }}>
                    <th>ID</th><th>Type</th><th>Title</th><th>Reason</th><th>Next Action</th><th>New ETA</th><th>Owner</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {worklog.carryForward.map((item, index) => (
                    <tr key={`${item.id}-${index}`}>
                      <td style={tableCell}><Field value={item.id} onChange={(e) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, id: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Pick value={item.type} values={ENTRY_TYPE_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, type: v as EntryType } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.title} onChange={(e) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, title: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.reason} onChange={(e) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, reason: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.nextAction} onChange={(e) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, nextAction: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Field value={item.newEta} onChange={(e) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, newEta: e.target.value } : x) }))} /></td>
                      <td style={tableCell}><Pick value={item.owner} values={assigneeOptions} onChange={(v) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, owner: v as Assignee } : x) }))} /></td>
                      <td style={tableCell}><button onClick={() => setWorklog((p) => ({ ...p, carryForward: p.carryForward.filter((_, i) => i !== index) }))}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section style={card}>
            <h3 style={{ marginTop: 0 }}>Notes</h3>
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
              <Area rows={4} placeholder="Decisions" value={worklog.notes.decisions} onChange={(e) => setWorklog((p) => ({ ...p, notes: { ...p.notes, decisions: e.target.value } }))} />
              <Area rows={4} placeholder="Technical notes" value={worklog.notes.technicalNotes} onChange={(e) => setWorklog((p) => ({ ...p, notes: { ...p.notes, technicalNotes: e.target.value } }))} />
              <Area rows={4} placeholder="Follow-ups" value={worklog.notes.followUps} onChange={(e) => setWorklog((p) => ({ ...p, notes: { ...p.notes, followUps: e.target.value } }))} />
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
