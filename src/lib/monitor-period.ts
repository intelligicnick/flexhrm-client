export type MonitorPeriod = "daily" | "weekly" | "monthly";

export const PERIOD_LABELS: Record<MonitorPeriod, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseYearMonth(yearMonth: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

function addMonths(yearMonth: string, delta: number): string {
  const parsed = parseYearMonth(yearMonth);
  if (!parsed) return yearMonth;
  const d = new Date(parsed.year, parsed.month - 1 + delta, 1, 12, 0, 0);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Calendar weeks in a month: days 1–7, 8–14, … (matches payroll “First week” presets). */
export function weeksInMonth(yearMonth: string): number {
  const parsed = parseYearMonth(yearMonth);
  if (!parsed) return 4;
  const lastDay = new Date(parsed.year, parsed.month, 0).getDate();
  return Math.ceil(lastDay / 7);
}

export function weekOptionLabel(weekIndex: number): string {
  const n = weekIndex % 100;
  const suffix =
    n >= 11 && n <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${weekIndex}${suffix} week`;
}

export function isoDateToMonthWeek(iso: string): { month: string; week: number } {
  const ref = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(ref.getTime())) {
    const today = toLocalDateKey(new Date());
    return { month: today.slice(0, 7), week: 1 };
  }
  const month = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, "0")}`;
  const week = Math.ceil(ref.getDate() / 7);
  return { month, week };
}

export function monthWeekToIsoDate(yearMonth: string, weekIndex: number): string {
  const parsed = parseYearMonth(yearMonth);
  if (!parsed) return yearMonth;
  const maxWeek = weeksInMonth(yearMonth);
  const week = Math.min(Math.max(1, weekIndex), maxWeek);
  const startDay = (week - 1) * 7 + 1;
  return `${yearMonth}-${String(startDay).padStart(2, "0")}`;
}

export function monthWeekRange(
  yearMonth: string,
  weekIndex: number,
): { startDate: string; endDate: string; dates: string[] } {
  const parsed = parseYearMonth(yearMonth);
  if (!parsed) {
    const today = toLocalDateKey(new Date());
    return { startDate: today, endDate: today, dates: [today] };
  }
  const maxWeek = weeksInMonth(yearMonth);
  const week = Math.min(Math.max(1, weekIndex), maxWeek);
  const lastDay = new Date(parsed.year, parsed.month, 0).getDate();
  const startDay = (week - 1) * 7 + 1;
  const endDay = Math.min(week * 7, lastDay);
  const dates: string[] = [];
  for (let day = startDay; day <= endDay; day++) {
    dates.push(
      `${parsed.year}-${String(parsed.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    );
  }
  return { startDate: dates[0], endDate: dates[dates.length - 1], dates };
}

/** Same rules as backend resolveDateRange (month weeks, calendar month). */
export function resolveDateRange(
  referenceDate: string,
  period: MonitorPeriod = "daily",
): { startDate: string; endDate: string; dates: string[] } {
  const ref = new Date(`${referenceDate}T12:00:00`);
  if (Number.isNaN(ref.getTime())) {
    const today = toLocalDateKey(new Date());
    return { startDate: today, endDate: today, dates: [today] };
  }

  if (period === "daily") {
    return { startDate: referenceDate, endDate: referenceDate, dates: [referenceDate] };
  }

  if (period === "weekly") {
    const { month, week } = isoDateToMonthWeek(referenceDate);
    return monthWeekRange(month, week);
  }

  const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
  const dates: string[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    dates.push(toLocalDateKey(d));
  }
  return { startDate: dates[0], endDate: dates[dates.length - 1], dates };
}

export function shiftWeeklyDate(date: string, direction: -1 | 1): string {
  const { month, week } = isoDateToMonthWeek(date);
  let nextWeek = week + direction;
  let nextMonth = month;
  if (nextWeek < 1) {
    nextMonth = addMonths(month, -1);
    nextWeek = weeksInMonth(nextMonth);
  } else if (nextWeek > weeksInMonth(nextMonth)) {
    nextMonth = addMonths(month, 1);
    nextWeek = 1;
  }
  return monthWeekToIsoDate(nextMonth, nextWeek);
}

export function isCurrentMonitorPeriod(period: MonitorPeriod, date: string, today: string): boolean {
  if (period === "daily") return date === today;
  if (period === "monthly") return date.slice(0, 7) === today.slice(0, 7);
  const a = isoDateToMonthWeek(date);
  const b = isoDateToMonthWeek(today);
  return a.month === b.month && a.week === b.week;
}

export function periodRangeLabel(
  period: MonitorPeriod,
  date: string,
  startDate?: string,
  endDate?: string,
): string {
  if (period === "daily") return date;
  if (startDate && endDate) return `${startDate} → ${endDate}`;
  const resolved = resolveDateRange(date, period);
  return `${resolved.startDate} → ${resolved.endDate}`;
}

export function snapDateForPeriod(date: string, period: MonitorPeriod): string {
  if (period === "daily") return date;
  return resolveDateRange(date, period).startDate;
}