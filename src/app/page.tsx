"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ASSIGNEE_OPTIONS,
  BUG_SEVERITY_OPTIONS,
  ENTRY_TYPE_OPTIONS,
  STATUS_OPTIONS,
  URGENCY_OPTIONS,
} from "@/lib/worklog-options";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

type Assignee = (typeof ASSIGNEE_OPTIONS)[number] | "";
type Urgency = (typeof URGENCY_OPTIONS)[number];
type Status = (typeof STATUS_OPTIONS)[number];
type Severity = (typeof BUG_SEVERITY_OPTIONS)[number];
type EntryType = (typeof ENTRY_TYPE_OPTIONS)[number];

type FeatureTask = { id: string; title: string; urgency: Urgency; assignedTo: Assignee; status: Status; eta: string; dependencies: string; notes: string; };
type BugTask = { id: string; title: string; severity: Severity; urgency: Urgency; assignedTo: Assignee; status: Status; reproSteps: string; rootCause: string; fixPlan: string; notes: string; };
type CompletedItem = { id: string; type: EntryType; title: string; completedBy: Assignee; time: string; reference: string; remarks: string; };
type CarryForwardItem = { id: string; type: EntryType; title: string; reason: string; nextAction: string; newEta: string; owner: Assignee; };

type Worklog = {
  logDate: string;
  dailySummary: { focus: string; risksOrBlockers: string; priorityForToday: string; };
  featureTasks: FeatureTask[];
  bugTasks: BugTask[];
  completedToday: CompletedItem[];
  carryForward: CarryForwardItem[];
  notes: { decisions: string; technicalNotes: string; followUps: string; };
};

type WorklogSummary = { _id: string; logDate: string; featureCount: number; bugCount: number; completedCount: number; };

const assigneeOptions: Assignee[] = ["", ...ASSIGNEE_OPTIONS];

function today() { return new Date().toISOString().slice(0, 10); }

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
  return <Input {...props} className="h-9 w-full min-w-[80px]" />;
}

function Area({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <Textarea {...props} className={`min-h-[80px] ${className || ""}`} />;
}

function Pick({ value, values, onChange }: { value: string; values: readonly string[]; onChange: (v: string) => void; }) {
  const displayValue = value === "" ? "unassigned" : value;
  return (
    <Select value={displayValue} onValueChange={(val) => onChange(val === "unassigned" ? "" : val)}>
      <SelectTrigger className="h-9 w-full min-w-[120px]">
        <SelectValue placeholder="Select..." />
      </SelectTrigger>
      <SelectContent>
        {values.map((v) => {
          const itemVal = v === "" ? "unassigned" : v;
          return (
            <SelectItem key={itemVal} value={itemVal}>
              {itemVal}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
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
    try {
      const res = await fetch("/api/worklogs?limit=40", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed loading list");
      setRecent(data.worklogs || []);
    } catch {}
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
    return <main className="p-8 text-center text-muted-foreground animate-pulse text-lg">Loading tracker...</main>;
  }

  return (
    <main className="max-w-[1600px] mx-auto p-6 flex flex-col gap-6 bg-slate-50 border-slate-200 min-h-screen">
      <Card className="shadow-sm border-slate-200">
        <CardHeader className="pb-4">
          <CardTitle className="text-2xl text-slate-800">AOTF Internal Dev Tracker</CardTitle>
          <CardDescription>Standalone tool in tracker folder. No auth. Assignees are limited to pritam and sayantan.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4 items-center flex-wrap">
            <Input type="date" className="w-auto h-10" value={date} onChange={(e) => setDate(e.target.value)} />
            <Button variant="outline" onClick={() => setWorklog(newEmpty(date))}>New Blank Sheet</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving..." : "Save Worklog"}</Button>
            {message && <Badge variant={message.includes("success") ? "default" : "destructive"} className="ml-2 text-sm">{message}</Badge>}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-[280px_1fr] items-start">
        <Card className="shadow-sm border-slate-200 sticky top-6">
          <CardHeader>
            <CardTitle className="text-lg">Recent Dates</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {recent.map((r) => (
              <Button 
                key={r._id} 
                variant={r.logDate === date ? "default" : "outline"}
                className={`h-auto py-2 px-3 justify-start flex-col items-start gap-1`}
                onClick={() => setDate(r.logDate)}
              >
                <span className="font-semibold">{r.logDate}</span>
                <span className="text-xs opacity-75">F: {r.featureCount} · B: {r.bugCount} · C: {r.completedCount}</span>
              </Button>
            ))}
          </CardContent>
        </Card>

        <div className="grid gap-6">
          <Card className="shadow-sm border-slate-200">
            <CardHeader><CardTitle>Daily Summary</CardTitle></CardHeader>
            <CardContent className="grid gap-4 xl:grid-cols-3">
              <div className="grid gap-2"><div className="text-sm font-medium text-slate-700">Focus</div><Area placeholder="Focus" value={worklog.dailySummary.focus} onChange={(e) => setWorklog((p) => ({ ...p, dailySummary: { ...p.dailySummary, focus: e.target.value } }))} /></div>
              <div className="grid gap-2"><div className="text-sm font-medium text-slate-700">Risks / Blockers</div><Area placeholder="Risks / Blockers" value={worklog.dailySummary.risksOrBlockers} onChange={(e) => setWorklog((p) => ({ ...p, dailySummary: { ...p.dailySummary, risksOrBlockers: e.target.value } }))} /></div>
              <div className="grid gap-2"><div className="text-sm font-medium text-slate-700">Priority for today</div><Area placeholder="Priority for today" value={worklog.dailySummary.priorityForToday} onChange={(e) => setWorklog((p) => ({ ...p, dailySummary: { ...p.dailySummary, priorityForToday: e.target.value } }))} /></div>
            </CardContent>
          </Card>

          <Card className="shadow-sm border-slate-200 overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between pb-4 bg-slate-50 border-b">
              <CardTitle>Feature Tasks</CardTitle>
              <Button size="sm" onClick={() => setWorklog((p) => ({ ...p, featureTasks: [ ...p.featureTasks, { id: nextId("F", p.featureTasks.map((x) => x.id)), title: "", urgency: "U2", assignedTo: "", status: "todo", eta: "", dependencies: "", notes: "" } ] }))}>Add Feature</Button>
            </CardHeader>
            <div className="overflow-x-auto">
              <Table className="min-w-[1200px] border-b">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-[100px]">ID</TableHead>
                    <TableHead>Feature</TableHead>
                    <TableHead className="w-[100px]">Urgency</TableHead>
                    <TableHead className="w-[130px]">Assigned</TableHead>
                    <TableHead className="w-[140px]">Status</TableHead>
                    <TableHead className="w-[120px]">ETA</TableHead>
                    <TableHead>Dependencies</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead className="w-[80px]">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {worklog.featureTasks.map((item, index) => (
                    <TableRow key={`${item.id}-${index}`}>
                      <TableCell className="p-2 align-top"><Field value={item.id} onChange={(e) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, id: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.title} onChange={(e) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, title: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Pick value={item.urgency} values={URGENCY_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, urgency: v as Urgency } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Pick value={item.assignedTo} values={assigneeOptions} onChange={(v) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, assignedTo: v as Assignee } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Pick value={item.status} values={STATUS_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, status: v as Status } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Field type="date" value={item.eta} onChange={(e) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, eta: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.dependencies} onChange={(e) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, dependencies: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.notes} onChange={(e) => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.map((x, i) => i === index ? { ...x, notes: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700 hover:bg-red-50 mt-1" onClick={() => setWorklog((p) => ({ ...p, featureTasks: p.featureTasks.filter((_, i) => i !== index) }))}>Remove</Button></TableCell>
                    </TableRow>
                  ))}
                  {worklog.featureTasks.length === 0 && <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground h-24">No features added yet.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          </Card>

          <Card className="shadow-sm border-slate-200 overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between pb-4 bg-slate-50 border-b">
              <CardTitle>Bug Tasks</CardTitle>
              <Button size="sm" onClick={() => setWorklog((p) => ({ ...p, bugTasks: [ ...p.bugTasks, { id: nextId("B", p.bugTasks.map((x) => x.id)), title: "", severity: "major", urgency: "U2", assignedTo: "", status: "todo", reproSteps: "", rootCause: "", fixPlan: "", notes: "" } ] }))}>Add Bug</Button>
            </CardHeader>
            <div className="overflow-x-auto">
              <Table className="min-w-[1300px] border-b">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-[90px]">ID</TableHead>
                    <TableHead>Bug</TableHead>
                    <TableHead className="w-[120px]">Severity</TableHead>
                    <TableHead className="w-[100px]">Urgency</TableHead>
                    <TableHead className="w-[130px]">Assigned</TableHead>
                    <TableHead className="w-[140px]">Status</TableHead>
                    <TableHead>Repro</TableHead>
                    <TableHead>Root Cause</TableHead>
                    <TableHead>Fix Plan</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead className="w-[80px]">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {worklog.bugTasks.map((item, index) => (
                    <TableRow key={`${item.id}-${index}`}>
                      <TableCell className="p-2 align-top"><Field value={item.id} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, id: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.title} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, title: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Pick value={item.severity} values={BUG_SEVERITY_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, severity: v as Severity } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Pick value={item.urgency} values={URGENCY_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, urgency: v as Urgency } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Pick value={item.assignedTo} values={assigneeOptions} onChange={(v) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, assignedTo: v as Assignee } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Pick value={item.status} values={STATUS_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, status: v as Status } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.reproSteps} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, reproSteps: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.rootCause} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, rootCause: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.fixPlan} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, fixPlan: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.notes} onChange={(e) => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.map((x, i) => i === index ? { ...x, notes: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700 hover:bg-red-50 mt-1" onClick={() => setWorklog((p) => ({ ...p, bugTasks: p.bugTasks.filter((_, i) => i !== index) }))}>Remove</Button></TableCell>
                    </TableRow>
                  ))}
                  {worklog.bugTasks.length === 0 && <TableRow><TableCell colSpan={11} className="text-center text-muted-foreground h-24">No bugs added yet.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          </Card>

          <Card className="shadow-sm border-slate-200">
            <CardHeader><CardTitle>Assignment Board (Auto)</CardTitle></CardHeader>
            <CardContent>
              <div className="rounded-md border overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-100">
                    <TableRow>
                      <TableHead>Person</TableHead>
                      <TableHead>Tasks (Feature / Bug)</TableHead>
                      <TableHead className="text-center">Total</TableHead>
                      <TableHead className="text-center">In Progress</TableHead>
                      <TableHead className="text-center">Completed</TableHead>
                      <TableHead className="text-center w-[80px]">Blocked</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignmentRows.map((row) => (
                       <TableRow key={row.person}>
                         <TableCell className="font-medium">{row.person}</TableCell>
                         <TableCell className="text-muted-foreground text-sm">
                           {row.f.length > 0 && <span className="mr-2">F: {row.f.join(", ")}</span>}
                           {row.b.length > 0 && <span>B: {row.b.join(", ")}</span>}
                           {row.f.length === 0 && row.b.length === 0 && "-"}
                         </TableCell>
                         <TableCell className="text-center"><Badge variant="secondary">{row.total}</Badge></TableCell>
                         <TableCell className="text-center">{row.inProgress}</TableCell>
                         <TableCell className="text-center">{row.completed}</TableCell>
                         <TableCell className="text-center text-red-600 font-semibold">{row.blocked !== 0 ? row.blocked : "-"}</TableCell>
                       </TableRow>
                    ))}
                    {assignmentRows.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground h-24">No tasks assigned yet.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm border-slate-200 overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between pb-4 bg-slate-50 border-b">
              <CardTitle>Completed Today</CardTitle>
              <Button size="sm" onClick={() => setWorklog((p) => ({ ...p, completedToday: [ ...p.completedToday, { id: nextId("C", p.completedToday.map((x) => x.id)), type: "task", title: "", completedBy: "", time: "", reference: "", remarks: "" } ] }))}>Add Completed Item</Button>
            </CardHeader>
            <div className="overflow-x-auto">
              <Table className="min-w-[1000px] border-b">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-[100px]">ID</TableHead>
                    <TableHead className="w-[130px]">Type</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead className="w-[150px]">Completed By</TableHead>
                    <TableHead className="w-[120px]">Time Spend</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead>Remarks</TableHead>
                    <TableHead className="w-[80px]">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {worklog.completedToday.map((item, index) => (
                    <TableRow key={`${item.id}-${index}`}>
                      <TableCell className="p-2 align-top"><Field value={item.id} onChange={(e) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, id: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Pick value={item.type} values={ENTRY_TYPE_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, type: v as EntryType } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.title} onChange={(e) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, title: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Pick value={item.completedBy} values={assigneeOptions} onChange={(v) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, completedBy: v as Assignee } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Field value={item.time} placeholder="e.g. 2h" onChange={(e) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, time: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.reference} onChange={(e) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, reference: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.remarks} onChange={(e) => setWorklog((p) => ({ ...p, completedToday: p.completedToday.map((x, i) => i === index ? { ...x, remarks: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700 hover:bg-red-50 mt-1" onClick={() => setWorklog((p) => ({ ...p, completedToday: p.completedToday.filter((_, i) => i !== index) }))}>Remove</Button></TableCell>
                    </TableRow>
                  ))}
                  {worklog.completedToday.length === 0 && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground h-24">No items completed yet.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          </Card>

          <Card className="shadow-sm border-slate-200 overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between pb-4 bg-slate-50 border-b">
              <CardTitle>Carry Forward</CardTitle>
              <Button size="sm" onClick={() => setWorklog((p) => ({ ...p, carryForward: [ ...p.carryForward, { id: nextId("CF", p.carryForward.map((x) => x.id)), type: "task", title: "", reason: "", nextAction: "", newEta: "", owner: "" } ] }))}>Add Carry Forward</Button>
            </CardHeader>
            <div className="overflow-x-auto">
              <Table className="min-w-[1000px] border-b">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-[100px]">ID</TableHead>
                    <TableHead className="w-[130px]">Type</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Next Action</TableHead>
                    <TableHead className="w-[130px]">New ETA</TableHead>
                    <TableHead className="w-[150px]">Owner</TableHead>
                    <TableHead className="w-[80px]">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {worklog.carryForward.map((item, index) => (
                    <TableRow key={`${item.id}-${index}`}>
                      <TableCell className="p-2 align-top"><Field value={item.id} onChange={(e) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, id: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Pick value={item.type} values={ENTRY_TYPE_OPTIONS} onChange={(v) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, type: v as EntryType } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.title} onChange={(e) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, title: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.reason} onChange={(e) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, reason: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Area className="min-h-[36px] h-9 py-2" value={item.nextAction} onChange={(e) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, nextAction: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Field type="date" value={item.newEta} onChange={(e) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, newEta: e.target.value } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Pick value={item.owner} values={assigneeOptions} onChange={(v) => setWorklog((p) => ({ ...p, carryForward: p.carryForward.map((x, i) => i === index ? { ...x, owner: v as Assignee } : x) }))} /></TableCell>
                      <TableCell className="p-2 align-top"><Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700 hover:bg-red-50 mt-1" onClick={() => setWorklog((p) => ({ ...p, carryForward: p.carryForward.filter((_, i) => i !== index) }))}>Remove</Button></TableCell>
                    </TableRow>
                  ))}
                  {worklog.carryForward.length === 0 && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground h-24">No carry forwards added yet.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          </Card>

          <Card className="shadow-sm border-slate-200">
            <CardHeader><CardTitle>Notes</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-3">
              <div className="grid gap-2"><div className="text-sm font-medium text-slate-700">Decisions</div><Area placeholder="Decisions" value={worklog.notes.decisions} onChange={(e) => setWorklog((p) => ({ ...p, notes: { ...p.notes, decisions: e.target.value } }))} /></div>
              <div className="grid gap-2"><div className="text-sm font-medium text-slate-700">Technical notes</div><Area placeholder="Technical notes" value={worklog.notes.technicalNotes} onChange={(e) => setWorklog((p) => ({ ...p, notes: { ...p.notes, technicalNotes: e.target.value } }))} /></div>
              <div className="grid gap-2"><div className="text-sm font-medium text-slate-700">Follow-ups</div><Area placeholder="Follow-ups" value={worklog.notes.followUps} onChange={(e) => setWorklog((p) => ({ ...p, notes: { ...p.notes, followUps: e.target.value } }))} /></div>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
