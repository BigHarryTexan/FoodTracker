/* Local timezone date utilities (00:00 local boundary, Sunday-first default) */

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function addDays(dateKey: string, delta: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toLocalDateKey(d);
}

export function getLocalTimeString(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatDisplayTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function formatDisplayDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const today = toLocalDateKey(new Date());
  const yesterday = addDays(today, -1);
  if (dateKey === today) {
    return `Today · ${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
  }
  if (dateKey === yesterday) {
    return `Yesterday · ${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
  }
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function formatBackupTimestamp(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}_${pad2(date.getHours())}${pad2(date.getMinutes())}`;
}

export function getWeekBounds(dateKey: string, weekStartsOn: 0 | 1 = 0): {
  startDateKey: string;
  endDateKey: string;
} {
  const d = parseDateKey(dateKey);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = (day - weekStartsOn + 7) % 7;
  const start = addDays(dateKey, -diff);
  const end = addDays(start, 6);
  return { startDateKey: start, endDateKey: end };
}

export function getMonthBounds(dateKey: string): {
  startDateKey: string;
  endDateKey: string;
} {
  const d = parseDateKey(dateKey);
  const start = new Date(d.getFullYear(), d.getMonth(), 1);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return {
    startDateKey: toLocalDateKey(start),
    endDateKey: toLocalDateKey(end),
  };
}

export function shiftMonth(dateKey: string, deltaMonths: number): string {
  const d = parseDateKey(dateKey);
  const target = new Date(d.getFullYear(), d.getMonth() + deltaMonths, 1);
  return toLocalDateKey(target);
}

export function enumerateDateKeys(startDateKey: string, endDateKey: string): string[] {
  const keys: string[] = [];
  let cursor = startDateKey;
  let guard = 0;
  while (cursor <= endDateKey && guard < 4000) {
    keys.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return keys;
}

export function combineDateKeyAndTime(dateKey: string, timeHHMM: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm] = timeHHMM.split(':').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
  return dt.toISOString();
}
