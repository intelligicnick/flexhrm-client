import type { MonitorAgentTask } from "./monitor-api";

export type DateRangePreset = "today" | "week" | "month" | "custom";

export function localTodayIso(ref = new Date()): string {
  return `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, "0")}-${String(ref.getDate()).padStart(2, "0")}`;
}

function isoFromDate(d: Date): string {
  return localTodayIso(d);
}

export function localWeekRange(ref = new Date()): { from: string; to: string } {
  const day = ref.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const start = new Date(ref);
  start.setDate(ref.getDate() + mondayOffset);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { from: isoFromDate(start), to: isoFromDate(end) };
}

export function localMonthRange(ref = new Date()): { from: string; to: string } {
  const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
  return { from: isoFromDate(start), to: isoFromDate(end) };
}

export function rangeForPreset(
  preset: DateRangePreset,
  custom?: { from: string; to: string },
  ref = new Date(),
): { from: string; to: string } {
  if (preset === "today") {
    const t = localTodayIso(ref);
    return { from: t, to: t };
  }
  if (preset === "week") return localWeekRange(ref);
  if (preset === "month") return localMonthRange(ref);
  const from = custom?.from?.slice(0, 10) || localTodayIso(ref);
  const to = custom?.to?.slice(0, 10) || from;
  return from <= to ? { from, to } : { from: to, to: from };
}

/** Inclusive list of YYYY-MM-DD from `from` through `to`. */
export function dayKeysInRange(from: string, to: string): string[] {
  const out: string[] = [];
  const start = new Date(`${from}T12:00:00`);
  const end = new Date(`${to}T12:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return out;
  const cur = new Date(start);
  while (cur <= end) {
    out.push(isoFromDate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

export function bucketDateIso(task: MonitorAgentTask): string {
  const due = task.dueDate?.trim().slice(0, 10);
  if (due && /^\d{4}-\d{2}-\d{2}$/.test(due)) return due;
  if (task.createdAt) {
    const d = new Date(task.createdAt);
    if (!Number.isNaN(d.getTime())) return localTodayIso(d);
  }
  return "";
}

export function isInRange(dayIso: string, from: string, to: string): boolean {
  if (!dayIso) return false;
  return dayIso >= from && dayIso <= to;
}

export type DayBundleStats = {
  total: number;
  pending: number;
  done: number;
  cancelled: number;
  submitted: number;
};

export type DayBundle = {
  dayIso: string;
  tasks: MonitorAgentTask[];
  stats: DayBundleStats;
};

export function statsForTasks(tasks: MonitorAgentTask[]): DayBundleStats {
  let pending = 0;
  let done = 0;
  let cancelled = 0;
  let submitted = 0;
  for (const t of tasks) {
    if (t.createdBy === "employee-self") submitted += 1;
    if (t.status === "pending") pending += 1;
    else if (t.status === "done") done += 1;
    else if (t.status === "cancelled") cancelled += 1;
  }
  return { total: tasks.length, pending, done, cancelled, submitted };
}

export function groupTasksByEmployeeDay(
  tasks: MonitorAgentTask[],
  from: string,
  to: string,
): Map<string, Map<string, MonitorAgentTask[]>> {
  const byEmployee = new Map<string, Map<string, MonitorAgentTask[]>>();
  for (const task of tasks) {
    const day = bucketDateIso(task);
    if (!isInRange(day, from, to)) continue;
    let byDay = byEmployee.get(task.employeeId);
    if (!byDay) {
      byDay = new Map();
      byEmployee.set(task.employeeId, byDay);
    }
    const list = byDay.get(day) ?? [];
    list.push(task);
    byDay.set(day, list);
  }
  return byEmployee;
}

export function formatDayColumnLabel(dayIso: string, todayIso = localTodayIso()): string {
  const d = new Date(`${dayIso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dayIso;
  const weekday = d.toLocaleDateString(undefined, { weekday: "short" });
  const rest = d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  if (dayIso === todayIso) return `Today · ${weekday} ${rest}`;
  return `${weekday} ${rest}`;
}

export function boardFetchParams(
  preset: DateRangePreset,
  custom?: { from: string; to: string },
): {
  deadline?: "today" | "week";
  dueFrom?: string;
  dueTo?: string;
} {
  if (preset === "today") return { deadline: "today" };
  if (preset === "week") return { deadline: "week" };
  const { from, to } = rangeForPreset(preset, custom);
  return { dueFrom: from, dueTo: to };
}