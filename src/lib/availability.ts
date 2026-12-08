import type { DayAvailability, Job } from "../data/types";
import { toMins } from "./dates";

export const DAY_START = 8 * 60;
export const DAY_END = 19 * 60;

export interface Block {
  start: number; // minutes
  end: number;
}
export interface JobBlock {
  start: number;
  end: number;
  job?: Job; // missing when the busy time comes from the technician's calendar only
}

/**
 * Free gaps of at least minMins within the working day, taken from the availability data
 * (jobs in demo mode, Calendar free/busy in Google mode).
 */
export function freeWindows(a: DayAvailability, minMins = 60): Block[] {
  if (a.onLeave) return [];
  const out: Block[] = [];
  let cur = DAY_START;
  for (const b of [...a.busy].sort((x, y) => toMins(x.start) - toMins(y.start))) {
    const s = toMins(b.start);
    if (s - cur >= minMins) out.push({ start: cur, end: s });
    cur = Math.max(cur, toMins(b.end));
  }
  if (DAY_END - cur >= minMins) out.push({ start: cur, end: DAY_END });
  return out;
}

/**
 * The day's busy times as blocks, with the matching job attached when there is one,
 * so a block can say who the customer is and open the job.
 */
export function busyBlocks(a: DayAvailability, jobs: Job[], date: string): JobBlock[] {
  const mine = jobs.filter((j) => j.techId === a.techId && j.date === date && j.start);
  const used = new Set<string>();
  return a.busy
    .map((b) => {
      const start = toMins(b.start);
      const end = toMins(b.end);
      const job = mine.find((j) => !used.has(j.id) && toMins(j.start!) === start);
      if (job) used.add(job.id);
      return { start, end, job };
    })
    .sort((x, y) => x.start - y.start);
}

export type TeamStatus = "free-all-day" | "mostly-free" | "free-morning" | "free-afternoon" | "has-free-time" | "fully-booked" | "on-leave";

const NOON = 13 * 60;

function overlap(blocks: Block[], from: number, to: number) {
  return blocks.reduce((m, b) => m + Math.max(0, Math.min(b.end, to) - Math.max(b.start, from)), 0);
}

/**
 * Label based on how much of the working day (8:00 to 19:00, 11 h) is free and where the gaps fall.
 * Morning is 8:00 to 13:00, afternoon 13:00 to 19:00. Only gaps of an hour or more count.
 */
export function statusOf(a: DayAvailability, blocks: JobBlock[]): TeamStatus {
  if (a.onLeave) return "on-leave";
  const free = freeWindows(a);
  if (free.length === 0) return "fully-booked";
  if (blocks.length === 0) return "free-all-day";
  const total = overlap(free, DAY_START, DAY_END);
  if (total >= 0.5 * (DAY_END - DAY_START)) return "mostly-free"; // half the day (5 h 30 min) or more free
  const morning = overlap(free, DAY_START, NOON);
  const afternoon = overlap(free, NOON, DAY_END);
  if (morning === 0 && afternoon > 0) return "free-afternoon";
  if (afternoon === 0 && morning > 0) return "free-morning";
  return "has-free-time";
}

export const STATUS_TEXT: Record<TeamStatus, string> = {
  "free-all-day": "Free all day",
  "mostly-free": "Mostly free",
  "free-morning": "Free in the morning",
  "free-afternoon": "Free this afternoon",
  "has-free-time": "Has free time",
  "fully-booked": "Fully booked",
  "on-leave": "On leave",
};

export function isFree(s: TeamStatus) {
  return s !== "fully-booked" && s !== "on-leave";
}

/** Start times on the half hour inside a free window, where a job of length durationMins fits. */
export function slotStarts(w: Block, durationMins = 60): number[] {
  const out: number[] = [];
  const first = Math.ceil(w.start / 30) * 30;
  for (let t = first; t + durationMins <= w.end; t += 60) out.push(t);
  return out;
}
