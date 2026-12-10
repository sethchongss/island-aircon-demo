export const STATUSES = ["New", "Booked", "Done", "Invoice sent", "Paid"] as const;
export type JobStatus = (typeof STATUSES)[number];

export interface Technician {
  id: string;
  name: string;
  phone: string;
  colour: string; // soft background colour used on the schedule
  calendarId?: string; // Google Calendar ID (Google mode)
  /** @deprecated Old leave list from the Technicians tab's leave_dates column. Still read so old Sheets keep working. */
  leave: string[];
}

export const LEAVE_TYPES = ["annual", "MC", "off"] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

/** One row in the Leave tab, the master record for leave. fromDate and toDate are inclusive. */
export interface Leave {
  id: string; // LV-001
  techId: string;
  fromDate: string; // ISO date
  toDate: string; // ISO date
  type: LeaveType;
  notes?: string;
  status: "active" | "cancelled";
  calendarEventId?: string;
}

/** Days a technician's calendar marks as leave with an all-day "Leave", "MC" or "Off" event (Google mode). */
export interface CalendarLeave {
  techId: string;
  date: string;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  address: string;
  units: string; // e.g. "2 x split"
  contract: boolean;
  renewalDate?: string; // ISO date, only when contract is true
  createdAt: string; // ISO date
  notes?: string;
}

export interface Job {
  id: string; // shared job ID: app, Sheet row and Calendar event
  clientId: string;
  date?: string; // ISO date, empty when not yet scheduled
  start?: string; // "HH:MM"
  durationMins: number;
  techId?: string;
  service: string; // e.g. "2 x split" or "2 x split, chemical wash"
  price: number; // S$
  status: JobStatus;
  lastService?: string;
  nextVisit?: string;
  notes?: string;
  invoiceNo?: string;
  invoiceSentAt?: string;
  paidAt?: string;
}

export type ApprovalKind = "reply" | "report" | "invoice";

export interface Approval {
  id: string;
  kind: ApprovalKind;
  jobId?: string;
  clientId?: string;
  to: string;
  title: string;
  body: string;
  status: "waiting" | "approved";
  createdAt: string; // ISO date time
  approvedAt?: string;
}

export interface Activity {
  id: string;
  at: string; // ISO date time
  text: string;
}

export interface Snapshot {
  clients: Client[];
  jobs: Job[];
  technicians: Technician[];
  leaves: Leave[];
  /** Google mode only: leave days found on the calendars but not in the Leave tab. */
  calendarLeave?: CalendarLeave[];
}

/** Availability for one technician on one day. */
export interface DayAvailability {
  techId: string;
  onLeave: boolean;
  busy: { start: string; end: string }[]; // "HH:MM"
}

export const SERVICES: { label: string; price: number; durationMins: number }[] = [
  { label: "1 x window", price: 80, durationMins: 60 },
  { label: "1 x split", price: 90, durationMins: 60 },
  { label: "2 x split", price: 160, durationMins: 90 },
  { label: "3 x split", price: 210, durationMins: 120 },
  { label: "2 x split, chemical wash", price: 240, durationMins: 150 },
];

export function serviceFor(label: string) {
  return SERVICES.find((s) => s.label === label);
}
