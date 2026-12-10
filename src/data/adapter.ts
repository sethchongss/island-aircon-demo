import { isOnLeave } from "../lib/leave";
import type { Client, DayAvailability, Job, Leave, Snapshot, Technician } from "./types";

/**
 * The UI talks only to this interface. Two implementations:
 *  - DemoAdapter: seeded dummy data kept in the browser (localStorage). Zero configuration.
 *  - GoogleAdapter: calls the Worker API, which reads and writes Google Sheets (system of record)
 *    and Google Calendar (one calendar per technician).
 */
export interface DataAdapter {
  readonly mode: "demo" | "google";
  load(): Promise<Snapshot>;
  addClient(client: Client): Promise<void>;
  updateClient(client: Client): Promise<void>;
  /** Writes the job row and, when scheduled, creates the technician's calendar event. */
  addJob(job: Job): Promise<void>;
  /** Updates the job row and keeps the calendar event in step (time, technician, date). */
  updateJob(job: Job, previous: Job): Promise<void>;
  updateTechnician(tech: Technician): Promise<void>;
  /** Adds a Leave row and, in Google mode, an all-day event on the technician's calendar. */
  addLeave(leave: Leave): Promise<void>;
  /** Marks the Leave row cancelled and, in Google mode, deletes its calendar event. */
  /** Cancels leave for a technician on one day (Leave rows and leave calendar events). */
  removeLeaveDay(techId: string, date: string): Promise<void>;
  /** Free or busy per technician for one day. */
  availability(date: string, snapshot: Snapshot): Promise<DayAvailability[]>;
  /** Demo only: put the seeded data back. */
  reset?(): Promise<Snapshot>;
}

/** Availability worked out from the jobs themselves (used in demo mode). */
export function availabilityFromJobs(date: string, snap: Snapshot): DayAvailability[] {
  return snap.technicians.map((t) => ({
    techId: t.id,
    onLeave: isOnLeave(snap, t.id, date),
    busy: snap.jobs
      .filter((j) => j.techId === t.id && j.date === date && j.start)
      .sort((a, b) => a.start!.localeCompare(b.start!))
      .map((j) => {
        const [h, m] = j.start!.split(":").map(Number);
        const end = h * 60 + m + j.durationMins;
        return { start: j.start!, end: `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}` };
      }),
  }));
}
