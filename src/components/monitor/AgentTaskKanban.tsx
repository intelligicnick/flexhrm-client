import React, { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import type { AgentTaskStatus, MonitorAgentTask } from "../../lib/monitor-api";
import {
  DateRangePreset,
  DayBundle,
  formatDayColumnLabel,
  groupTasksByEmployeeDay,
  localTodayIso,
  rangeForPreset,
  statsForTasks,
} from "../../lib/agent-task-day-buckets";

export type KanbanEmployee = {
  id: string;
  employeeCode: string;
  name: string;
  isOnline?: boolean;
};

type AgentTaskKanbanProps = {
  employees: KanbanEmployee[];
  allTasks: MonitorAgentTask[];
  loading?: boolean;
  readOnly?: boolean;
  onOpenDay: (employeeId: string, dayIso: string, tasks: MonitorAgentTask[]) => void;
  onRequestAddTask?: (employeeId: string, dayIso: string) => void;
  onReopenDayTasks?: (tasks: MonitorAgentTask[]) => void;
};

type BoardStatusFilter = AgentTaskStatus | "all";
type BoardSourceFilter = "all" | "assigned" | "submitted" | "recurring";

function boardTaskSource(task: MonitorAgentTask): "assigned" | "submitted" | "recurring" {
  if (task.createdBy === "employee-self") return "submitted";
  if (task.recurringTemplateId?.trim()) return "recurring";
  return "assigned";
}

const SOURCE_CHIP_OPTIONS: { id: BoardSourceFilter; label: string; title: string }[] = [
  { id: "all", label: "All", title: "All task types" },
  { id: "assigned", label: "Admin", title: "Assigned by admin" },
  { id: "submitted", label: "Agent", title: "Submitted by employee in Workspace" },
  { id: "recurring", label: "Repeat", title: "Recurring monthly tasks" },
];

const STATUS_CHIP_OPTIONS: { id: BoardStatusFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "done", label: "Done" },
  { id: "cancelled", label: "Cancel" },
];

const BOARD_ICON_BTN =
  "h-6 w-7 shrink-0 p-0 rounded border inline-flex items-center justify-center";
const BOARD_CHIP =
  "h-7 px-1.5 text-[10px] font-bold rounded-md border inline-flex items-center justify-center leading-none";

function filterEmployeeTasks(
  tasks: MonitorAgentTask[],
  employeeId: string,
  search: string,
  status: BoardStatusFilter,
  source: BoardSourceFilter,
): MonitorAgentTask[] {
  const q = search.trim().toLowerCase();
  return tasks.filter((t) => {
    if (t.employeeId !== employeeId) return false;
    if (status !== "all" && t.status !== status) return false;
    if (source !== "all" && boardTaskSource(t) !== source) return false;
    if (!q) return true;
    const hay = `${t.title} ${t.description || ""} ${t.completionNote || ""}`.toLowerCase();
    return hay.includes(q);
  });
}

function DayCard({
  bundle,
  dayLabel,
  isToday,
  readOnly,
  onOpen,
  onReopenDayTasks,
}: {
  bundle: DayBundle;
  dayLabel: string;
  isToday: boolean;
  readOnly?: boolean;
  onOpen: () => void;
  onReopenDayTasks?: (tasks: MonitorAgentTask[]) => void;
}) {
  const { stats, tasks } = bundle;
  const canReopen = tasks.some(
    (t) => !t.archived && (t.status === "done" || t.status === "cancelled"),
  );

  return (
    <div
      className={`w-full text-left rounded-lg border bg-white p-2.5 shadow-xs flex flex-col overflow-hidden max-h-[260px] ${
        isToday ? "border-[#ff791a]/50 ring-1 ring-[#ff791a]/15" : "border-slate-200"
      }`}
    >
      <div className="shrink-0 flex items-start justify-between gap-1.5">
        <div className="min-w-0">
          <p
            className={`text-[10px] font-bold uppercase tracking-wide ${
              isToday ? "text-[#ff791a]" : "text-slate-500"
            }`}
          >
            {dayLabel}
          </p>
          <p className="text-xs font-bold text-slate-800 mt-0.5">
            {stats.total} task{stats.total === 1 ? "" : "s"}
          </p>
          <p className="text-[10px] text-slate-500">
            {[stats.pending ? `${stats.pending} pending` : null, stats.done ? `${stats.done} done` : null]
              .filter(Boolean)
              .join(" · ")}
            {stats.submitted > 0 ? ` · ${stats.submitted} submitted` : ""}
          </p>
        </div>
        {tasks.length > 0 && (
          <div className="flex flex-col items-end gap-1 shrink-0">
            <button
              type="button"
              className="text-[11px] font-semibold text-[#ff791a] hover:underline"
              onClick={onOpen}
            >
              Details
            </button>
            {canReopen && !readOnly && onReopenDayTasks && (
              <button
                type="button"
                className="text-[11px] font-semibold text-slate-600 hover:text-[#ff791a] hover:underline"
                onClick={() => onReopenDayTasks(tasks)}
              >
                Reopen
              </button>
            )}
          </div>
        )}
      </div>
      <ul className="mt-2 flex flex-col gap-1.5 border-t border-slate-100 pt-2 overflow-y-auto overscroll-contain min-h-0 flex-1">
        {tasks.map((t) => (
          <li key={t.id} className="flex flex-col gap-0.5 text-left">
            <span className="flex gap-1.5 items-start text-[11px] text-slate-800">
              <span
                className={`mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 ${
                  t.status === "done"
                    ? "bg-green-500"
                    : t.status === "cancelled"
                      ? "bg-slate-300"
                      : "bg-amber-400"
                }`}
              />
              <span>{t.title}</span>
            </span>
            {t.completionNote?.trim() && (
              <span className="text-[10px] text-slate-500 pl-3 line-clamp-2">{t.completionNote.trim()}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EmployeeBoard({
  employee,
  allTasks,
  todayIso,
  readOnly,
  onOpenDay,
  onRequestAddTask,
  onReopenDayTasks,
}: {
  employee: KanbanEmployee;
  allTasks: MonitorAgentTask[];
  todayIso: string;
  readOnly?: boolean;
  onOpenDay: AgentTaskKanbanProps["onOpenDay"];
  onRequestAddTask?: AgentTaskKanbanProps["onRequestAddTask"];
  onReopenDayTasks?: AgentTaskKanbanProps["onReopenDayTasks"];
}) {
  const [datePreset, setDatePreset] = useState<DateRangePreset>("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [statusFilter, setStatusFilter] = useState<BoardStatusFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<BoardSourceFilter>("all");
  const searchExpanded = searchOpen || search.trim().length > 0;

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  const range = useMemo(
    () => rangeForPreset(datePreset, { from: customFrom, to: customTo }),
    [datePreset, customFrom, customTo],
  );
  const filtered = useMemo(
    () => filterEmployeeTasks(allTasks, employee.id, search, statusFilter, sourceFilter),
    [allTasks, employee.id, search, statusFilter, sourceFilter],
  );

  const bundlesByDay = useMemo(() => {
    const grouped = groupTasksByEmployeeDay(filtered, range.from, range.to);
    return grouped.get(employee.id) ?? new Map<string, MonitorAgentTask[]>();
  }, [filtered, employee.id, range]);

  const activeDayKeys = useMemo(
    () => [...bundlesByDay.keys()].filter((d) => (bundlesByDay.get(d)?.length ?? 0) > 0).sort(),
    [bundlesByDay],
  );

  let rangeTotal = 0;
  let rangeDone = 0;
  for (const list of bundlesByDay.values()) {
    rangeTotal += list.length;
    rangeDone += list.filter((t) => t.status === "done").length;
  }

  function pickPreset(preset: DateRangePreset) {
    setDatePreset(preset);
    if (preset === "custom" && !customFrom) {
      const t = localTodayIso();
      setCustomFrom(t);
      setCustomTo(t);
    }
  }

  return (
    <section className="flex-shrink-0 w-[280px] bg-gradient-to-b from-slate-50 to-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col max-h-[calc(100vh-12rem)]">
      <header className="px-3 py-3 border-b border-slate-200 bg-white shrink-0">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-start gap-2">
            <h3 className="text-sm font-bold text-slate-900 leading-snug flex-1 min-w-0">
              {employee.name}
            </h3>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                className={`${BOARD_ICON_BTN} ${
                  searchExpanded
                    ? "bg-[#ff791a] text-white border-[#ff791a]"
                    : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"
                }`}
                aria-label="Search this employee's tasks"
                aria-expanded={searchExpanded}
                onClick={() => setSearchOpen((open) => !open)}
              >
                <Search size={13} aria-hidden />
              </button>
              {!readOnly && onRequestAddTask && (
                <button
                  type="button"
                  className={`${BOARD_ICON_BTN} border-[#ff791a]/40 text-[#ff791a] hover:bg-orange-50`}
                  aria-label={`Add task for ${employee.name}`}
                  title="Add task"
                  onClick={() => {
                    const due =
                      todayIso >= range.from && todayIso <= range.to ? todayIso : range.from;
                    onRequestAddTask(employee.id, due);
                  }}
                >
                  <Plus size={15} aria-hidden />
                </button>
              )}
            </div>
          </div>
          <span className="text-xs text-slate-500">{employee.employeeCode}</span>
          {employee.isOnline && (
            <span className="text-[10px] font-bold text-green-600 uppercase bg-green-50 px-2 py-0.5 rounded">
              Online
            </span>
          )}
          <span className="text-[11px] text-slate-500">
            {rangeTotal} task{rangeTotal === 1 ? "" : "s"} · {rangeDone} done
          </span>
        </div>
        {searchExpanded && (
          <div className="flex items-center gap-1 mt-2 rounded-md border border-slate-200 bg-slate-50 pl-2 pr-1 py-0.5 focus-within:border-[#ff791a]/40 focus-within:ring-1 focus-within:ring-[#ff791a]/20">
            <Search size={12} className="text-slate-400 shrink-0" aria-hidden />
            <input
              ref={searchInputRef}
              type="search"
              className="flex-1 min-w-0 border-0 py-1 text-[11px] bg-transparent outline-none placeholder:text-slate-400"
              placeholder="Search tasks…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (!searchOpen) setSearchOpen(true);
              }}
            />
            <button
              type="button"
              className="p-0.5 rounded text-slate-400 hover:bg-white hover:text-slate-600"
              aria-label="Close search"
              onClick={() => {
                setSearch("");
                setSearchOpen(false);
              }}
            >
              <X size={13} aria-hidden />
            </button>
          </div>
        )}
      </header>

      <div className="px-3 py-2 space-y-1.5 border-b border-slate-100 bg-slate-50/60 shrink-0">
        <div className="grid grid-cols-2 gap-1">
          {(
            [
              { id: "today" as const, label: "Today" },
              { id: "week" as const, label: "This week" },
              { id: "month" as const, label: "This month" },
              { id: "custom" as const, label: "Custom" },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={`${BOARD_CHIP} w-full ${
                datePreset === chip.id
                  ? "bg-[#ff791a] text-white border-[#ff791a]"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => pickPreset(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>
        {datePreset === "custom" && (
          <div className="grid grid-cols-2 gap-1">
            <input
              type="date"
              aria-label="From date"
              className="border border-slate-200 rounded-md px-1.5 py-1 text-[10px] bg-white min-w-0"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
            />
            <input
              type="date"
              aria-label="To date"
              className="border border-slate-200 rounded-md px-1.5 py-1 text-[10px] bg-white min-w-0"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
            />
          </div>
        )}
        <div className="grid grid-cols-4 gap-1">
          {STATUS_CHIP_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`${BOARD_CHIP} w-full ${
                statusFilter === opt.id
                  ? "bg-slate-800 text-white border-slate-800"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => setStatusFilter(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1">
          {SOURCE_CHIP_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              title={opt.title}
              className={`${BOARD_CHIP} w-full ${
                sourceFilter === opt.id
                  ? "bg-violet-700 text-white border-violet-700"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => setSourceFilter(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3">
        {activeDayKeys.length === 0 && readOnly ? (
          <p className="text-xs text-slate-400 text-center py-6">No tasks in this date range.</p>
        ) : (
          <div className="flex flex-col gap-3 items-stretch">
            {(activeDayKeys.length
              ? activeDayKeys
              : !readOnly
                ? [datePreset === "today" ? todayIso : range.from]
                : []
            ).map((dayIso) => {
              const dayTasks = bundlesByDay.get(dayIso) ?? [];
              const bundle = { dayIso, tasks: dayTasks, stats: statsForTasks(dayTasks) };
              const isToday = dayIso === todayIso;
              return (
                <DayCard
                  key={dayIso}
                  bundle={bundle}
                  dayLabel={formatDayColumnLabel(dayIso, todayIso)}
                  isToday={isToday}
                  readOnly={readOnly}
                  onOpen={() => onOpenDay(employee.id, dayIso, dayTasks)}
                  onReopenDayTasks={onReopenDayTasks}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export default function AgentTaskKanban({
  employees,
  allTasks,
  loading,
  readOnly,
  onOpenDay,
  onRequestAddTask,
  onReopenDayTasks,
}: AgentTaskKanbanProps) {
  const todayIso = localTodayIso();

  if (loading) {
    return <p className="text-sm text-slate-400 py-12 text-center">Loading boards…</p>;
  }

  if (!employees.length) {
    return (
      <p className="text-sm text-slate-400 py-12 text-center">
        No employees match your search.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto pb-2 -mx-1 px-1">
      <div className="flex flex-row flex-nowrap gap-6 items-start w-max min-w-full">
        {employees.map((employee) => (
          <EmployeeBoard
            key={employee.id}
            employee={employee}
            allTasks={allTasks}
            todayIso={todayIso}
            readOnly={readOnly}
            onOpenDay={onOpenDay}
            onRequestAddTask={onRequestAddTask}
            onReopenDayTasks={onReopenDayTasks}
          />
        ))}
      </div>
    </div>
  );
}