import type { Leave, Snapshot } from "../data/types";

/** Inclusive date range check on ISO dates (they sort as text). */
export function covers(l: Pick<Leave, "fromDate" | "toDate">, date: string) {
  return l.fromDate <= date && date <= l.toDate;
}

/** Every ISO date from a to b inclusive (capped to a year for safety). */
export function datesBetween(a: string, b: string): string[] {
  const out: string[] = [];
  let d = a;
  for (let i = 0; d <= b && i < 366; i++) {
    out.push(d);
    const [y, m, day] = d.split("-").map(Number);
    d = new Date(Date.UTC(y, m - 1, day + 1)).toISOString().slice(0, 10);
  }
  return out;
}

/**
 * Is this technician on leave on this day? True if any of these says so:
 *  - an active row in the Leave tab (the master),
 *  - an old value in the Technicians tab's leave_dates column,
 *  - an all-day "Leave", "MC" or "Off" event on the technician's calendar (Google mode).
 * The answer is yes or no, so the same leave from two sources is never counted twice.
 */
export function isOnLeave(snap: Pick<Snapshot, "technicians" | "leaves" | "calendarLeave">, techId: string, date: string): boolean {
  if ((snap.leaves ?? []).some((l) => l.techId === techId && l.status !== "cancelled" && covers(l, date))) return true;
  const t = snap.technicians.find((x) => x.id === techId);
  if (t?.leave?.includes(date)) return true;
  return (snap.calendarLeave ?? []).some((c) => c.techId === techId && c.date === date);
}

/** Active leave rows for a technician that cover a day. */
export function leaveOnDay(snap: Pick<Snapshot, "leaves">, techId: string, date: string): Leave[] {
  return (snap.leaves ?? []).filter((l) => l.techId === techId && l.status !== "cancelled" && covers(l, date));
}

export function nextLeaveId(leaves: Leave[]): string {
  const max = leaves.reduce((m, l) => {
    const n = Number(l.id.replace(/\D/g, ""));
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `LV-${String(max + 1).padStart(3, "0")}`;
}

export function leaveLabel(type: Leave["type"]) {
  return type === "MC" ? "MC" : type === "off" ? "Off" : "Annual leave";
}
