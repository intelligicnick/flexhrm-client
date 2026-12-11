import { describe, expect, it } from "vitest";
import {
  bucketDateIso,
  dayKeysInRange,
  groupTasksByEmployeeDay,
  rangeForPreset,
  statsForTasks,
} from "./agent-task-day-buckets";
import type { MonitorAgentTask } from "./monitor-api";

function task(partial: Partial<MonitorAgentTask> & { id: string; employeeId: string; title: string }): MonitorAgentTask {
  return {
    employeeName: "Test",
    status: "pending",
    ...partial,
  };
}

describe("agent-task-day-buckets", () => {
  it("buckets by dueDate first", () => {
    expect(bucketDateIso(task({ id: "1", employeeId: "E1", title: "a", dueDate: "2026-12-11" }))).toBe("2026-12-11");
  });

  it("falls back to createdAt local date", () => {
    expect(
      bucketDateIso(
        task({
          id: "1",
          employeeId: "E1",
          title: "a",
          createdAt: "2026-12-10T18:30:00.000Z",
        }),
      ),
    ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("rangeForPreset today is single day", () => {
    const ref = new Date(2026, 11, 11, 10, 0, 0);
    const r = rangeForPreset("today", undefined, ref);
    expect(r.from).toBe("2026-12-11");
    expect(r.to).toBe(r.from);
  });

  it("dayKeysInRange is inclusive", () => {
    expect(dayKeysInRange("2026-12-09", "2026-12-11")).toEqual([
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
    ]);
  });

  it("groups multiple tasks on same employee-day", () => {
    const tasks = [
      task({ id: "1", employeeId: "E1", title: "one", dueDate: "2026-12-11", status: "done" }),
      task({ id: "2", employeeId: "E1", title: "two", dueDate: "2026-12-11", status: "pending" }),
      task({ id: "3", employeeId: "E1", title: "other", dueDate: "2026-12-10" }),
    ];
    const map = groupTasksByEmployeeDay(tasks, "2026-12-09", "2026-12-11");
    expect(map.get("E1")?.get("2026-12-11")?.length).toBe(2);
    expect(statsForTasks(map.get("E1")!.get("2026-12-11")!).total).toBe(2);
  });
});