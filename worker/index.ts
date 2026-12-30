import { Hono } from "hono";
import { thisWeekGrid } from "./thisweek";
import { syncSheetToCalendar } from "./sync";
import {
  appendRow,
  deleteEvent,
  eventBody,
  findJobEvent,
  freeBusy,
  googleConfigured,
  insertEvent,
  leaveOn,
  leaveEventBody,
  addDaysISO,
  sheetTabs,
  addTab,
  writeCells,
  TABS,
  allDayEvents,
  LEAVE_TITLE,
  moveEvent,
  patchEvent,
  normDate,
  normTime,
  readAll,
  upsertRow,
  type GoogleEnv,
} from "./google";

type Env = GoogleEnv & { ASSETS: Fetcher };

// Shapes shared with the front end (kept loose here to avoid a cross-project import).
interface Client {
  id: string;
  name: string;
  phone: string;
  address: string;
  units: string;
  contract: boolean;
  renewalDate?: string;
  createdAt: string;
  notes?: string;
}
interface Job {
  id: string;
  clientId: string;
  date?: string;
  start?: string;
  durationMins: number;
  techId?: string;
  service: string;
  price: number;
  status: string;
  lastService?: string;
  nextVisit?: string;
  notes?: string;
  invoiceNo?: string;
  invoiceSentAt?: string;
  paidAt?: string;
}
interface Leave {
  id: string;
  techId: string;
  fromDate: string;
  toDate: string;
  type: "annual" | "MC" | "off";
  notes?: string;
  status: "active" | "cancelled";
  calendarEventId?: string;
}
interface Technician {
  id: string;
  name: string;
  phone: string;
  colour: string;
  calendarId?: string;
  leave: string[];
}

const app = new Hono<{ Bindings: Env }>();

app.get("/api/config", (c) => c.json({ mode: googleConfigured(c.env) ? "google" : "demo" }));
app.get("/api/health", (c) => c.json({ ok: true }));

/** Runs the Sheet-to-Calendar reconcile on demand (same as the cron trigger). */
app.post("/api/sync", async (c) => {
  if (!googleConfigured(c.env)) return c.json({ error: "Google mode is off. The app runs on demo data in the browser." }, 404);
  const summary = await syncSheetToCalendar(c.env);
  console.log("sync (manual)", JSON.stringify(summary));
  return c.json({ ok: summary.errors === 0, syncedAt: new Date().toISOString(), summary });
});

// Everything below needs Google mode.
app.use("/api/*", async (c, next) => {
  if (!googleConfigured(c.env)) return c.json({ error: "Google mode is off. The app runs on demo data in the browser." }, 404);
  await next();
});

const clientRec = (x: Client) => ({
  client_id: x.id,
  name: x.name,
  phone: x.phone,
  address: x.address,
  units: x.units,
  contract: x.contract ? "yes" : "no",
  renewal_date: x.renewalDate,
  created_at: x.createdAt,
  notes: x.notes,
});
const jobRec = (x: Job, eventId?: string) => ({
  job_id: x.id,
  client_id: x.clientId,
  date: x.date,
  start: x.start,
  duration_mins: x.durationMins,
  technician_id: x.techId,
  service: x.service,
  price: x.price,
  status: x.status,
  last_service: x.lastService,
  next_visit: x.nextVisit,
  notes: x.notes,
  invoice_no: x.invoiceNo,
  invoice_sent_at: x.invoiceSentAt,
  paid_at: x.paidAt,
  calendar_event_id: eventId,
});

async function lookups(env: Env) {
  const { data: all, present } = await readAll(env);
  const technicians: Technician[] = all.Technicians.map((r, i) => ({
    id: r.technician_id,
    name: r.name,
    phone: r.phone,
    calendarId: r.calendar_id || undefined,
    colour: r.colour || ["#DCE7FB", "#E9E1F7", "#FBE8D6", "#DDF0DA"][i % 4],
    leave: r.leave_dates ? r.leave_dates.split(/[,;]\s*|\s+/).filter(Boolean).map(normDate) : [],
  }));
  const clients: Client[] = all.Clients.map((r) => ({
    id: r.client_id,
    name: r.name,
    phone: r.phone,
    address: r.address,
    units: r.units,
    contract: /^(y|yes|true|1)$/i.test(r.contract),
    renewalDate: normDate(r.renewal_date) || undefined,
    createdAt: normDate(r.created_at),
    notes: r.notes || undefined,
  }));
  const jobs: Job[] = all.Jobs.map((r) => ({
    id: r.job_id,
    clientId: r.client_id,
    date: normDate(r.date) || undefined,
    start: normTime(r.start) || undefined,
    durationMins: Number(r.duration_mins) || 90,
    techId: r.technician_id || undefined,
    service: r.service,
    price: Number(r.price) || 0,
    status: r.status || "New",
    lastService: normDate(r.last_service) || undefined,
    nextVisit: normDate(r.next_visit) || undefined,
    notes: r.notes || undefined,
    invoiceNo: r.invoice_no || undefined,
    invoiceSentAt: normDate(r.invoice_sent_at) || undefined,
    paidAt: normDate(r.paid_at) || undefined,
  }));
  const leaves: Leave[] = all.Leave.map((r) => ({
    id: r.leave_id,
    techId: r.technician_id,
    fromDate: normDate(r.from_date),
    toDate: normDate(r.to_date) || normDate(r.from_date),
    type: /mc/i.test(r.type) ? "MC" : /off/i.test(r.type) ? "off" : "annual",
    notes: r.notes || undefined,
    status: /cancel/i.test(r.status) ? "cancelled" : "active",
    calendarEventId: r.calendar_event_id || undefined,
  }));
  return { technicians, clients, jobs, leaves, present, eventIds: Object.fromEntries(all.Jobs.map((r) => [r.job_id, r.calendar_event_id])) };
}

/** Creates the Leave tab (with headers) and the formula-only "This week" tab if they are missing. */
async function ensureTabs(env: Env, present: Set<string>) {
  if (!present.has("Leave")) {
    await addTab(env, "Leave");
    await writeCells(env, "'Leave'!A1:H1", [[...TABS.Leave]]);
  }
  if (!present.has("This week")) {
    await addTab(env, "This week");
    await writeCells(env, "'This week'!A1", paddedGrid(thisWeekGrid(), 5), true);
  }
}

app.get("/api/data", async (c) => {
  const { technicians, clients, jobs, leaves, present } = await lookups(c.env);
  // Best effort: never fail loading because a tab could not be created.
  if (!present.has("Leave") || !present.has("This week")) {
    try {
      await ensureTabs(c.env, present);
    } catch (e) {
      console.error("Could not create Leave / This week tabs", e);
    }
  }
  const calendarLeave = await calendarLeaveDays(c.env, technicians, leaves);
  return c.json({ technicians, clients, jobs, leaves, calendarLeave });
});

const leaveRec = (l: Leave, eventId?: string) => ({
  leave_id: l.id,
  technician_id: l.techId,
  from_date: l.fromDate,
  to_date: l.toDate,
  type: l.type,
  notes: l.notes,
  calendar_event_id: eventId ?? l.calendarEventId,
  status: l.status,
});

/** Pads short rows with "" so a PUT clears old content in those cells (PUT leaves out cells that are not sent). */
function paddedGrid(grid: string[][], width: number) {
  return grid.map((r) => [...r, ...Array(Math.max(0, width - r.length)).fill("")]);
}

/** Rewrite the "This week" formulas, e.g. after the formulas in the app changed. */
app.post("/api/setup/this-week", async (c) => {
  const tabs = await sheetTabs(c.env);
  if (!tabs.some((t) => t.title === "This week")) await addTab(c.env, "This week");
  await writeCells(c.env, "'This week'!A1", paddedGrid(thisWeekGrid(), 5), true);
  return c.json({ ok: true });
});

async function ensureLeaveTab(env: Env) {
  const tabs = await sheetTabs(env);
  if (!tabs.some((t) => t.title === "Leave")) {
    await addTab(env, "Leave");
    await writeCells(env, "'Leave'!A1:H1", [[...TABS.Leave]]);
  }
}

/** Adds a Leave row (the master record) and an all-day event on the technician's calendar with the leave_id. */
app.post("/api/leave", async (c) => {
  const leave = await c.req.json<Leave>();
  await ensureLeaveTab(c.env);
  const { technicians } = await lookups(c.env);
  const tech = technicians.find((t) => t.id === leave.techId);
  let eventId: string | undefined;
  if (tech?.calendarId) {
    eventId = (await insertEvent(c.env, tech.calendarId, leaveEventBody(leave, tech.name))).id;
  }
  await appendRow(c.env, "Leave", leaveRec({ ...leave, status: "active" }, eventId));
  return c.json({ ok: true, eventId });
});

/**
 * Makes a technician available again on one day.
 *  - every active Leave row for that technician covering the day is marked cancelled and its calendar event deleted;
 *  - all-day Leave/MC/Off events on that day that have no Leave row (added straight in Google Calendar) are deleted too.
 */
app.post("/api/leave/cancel-day", async (c) => {
  const { techId, date } = await c.req.json<{ techId: string; date: string }>();
  if (!techId || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) return c.json({ error: "techId and date=YYYY-MM-DD are needed" }, 400);
  const { technicians, leaves } = await lookups(c.env);
  const tech = technicians.find((t) => t.id === techId);
  const matching = leaves.filter((l) => l.status === "active" && l.techId === techId && l.fromDate <= date && date <= (l.toDate || l.fromDate));
  const cancelled: string[] = [];
  let deletedEvents = 0;
  const activeIds = new Set(leaves.filter((l) => l.status === "active").map((l) => l.id));
  if (tech?.calendarId) {
    for (const e of await allDayEvents(c.env, tech.calendarId, date, date)) {
      const lid = e.extendedProperties?.private?.leaveId;
      // Linked to a Leave row being cancelled now, or a leave event with no active Leave row behind it.
      const linked = lid ? matching.some((l) => l.id === lid) : false;
      const orphan = !lid || !activeIds.has(lid);
      if (linked || (orphan && LEAVE_TITLE.test(e.summary ?? ""))) {
        await deleteEvent(c.env, tech.calendarId, e.id);
        deletedEvents++;
      }
    }
  }
  for (const l of matching) {
    await upsertRow(c.env, "Leave", l.id, leaveRec({ ...l, status: "cancelled" }, ""));
    cancelled.push(l.id);
  }
  return c.json({ ok: true, cancelled, deletedEvents });
});

app.post("/api/clients", async (c) => {
  const x = await c.req.json<Client>();
  await appendRow(c.env, "Clients", clientRec(x));
  return c.json({ ok: true });
});

app.put("/api/clients/:id", async (c) => {
  const x = await c.req.json<Client>();
  await upsertRow(c.env, "Clients", c.req.param("id")!, clientRec(x));
  return c.json({ ok: true });
});

/**
 * Only clears old leave_dates values (when someone is marked working on a day that was leave in the old column).
 * New leave goes in the Leave tab; the other Technicians columns are left as they are.
 */
app.put("/api/technicians/:id", async (c) => {
  const t = await c.req.json<Technician>();
  const { data: all } = await readAll(c.env);
  const row = all.Technicians.find((r) => r.technician_id === t.id);
  if (!row) return c.json({ error: "Technician not found" }, 404);
  await upsertRow(c.env, "Technicians", t.id, { ...row, leave_dates: (t.leave ?? []).join(", ") });
  return c.json({ ok: true });
});

/** Keeps the job's calendar event in step with the job row. Returns the event ID (if any). */
async function syncEvent(env: Env, job: Job, previous: Job | undefined) {
  const { technicians, clients } = await lookups(env);
  const tech = technicians.find((t) => t.id === job.techId);
  const prevTech = technicians.find((t) => t.id === previous?.techId);
  const client = clients.find((x) => x.id === job.clientId);
  const scheduled = job.date && job.start && tech?.calendarId && client;

  // Where does the event live now?
  let calId = prevTech?.calendarId;
  let ev = calId ? await findJobEvent(env, calId, job.id) : undefined;
  if (!ev && tech?.calendarId && tech.calendarId !== calId) {
    calId = tech.calendarId;
    ev = await findJobEvent(env, calId, job.id);
  }

  if (!scheduled) {
    if (ev && calId) await deleteEvent(env, calId, ev.id);
    return undefined;
  }
  const body = eventBody(env, { ...job, date: job.date!, start: job.start! }, client!, tech!.name);
  if (!ev) return (await insertEvent(env, tech!.calendarId!, body)).id;
  if (calId !== tech!.calendarId) {
    // Technician changed: move the event to the new technician's calendar, then update it.
    ev = await moveEvent(env, calId!, ev.id, tech!.calendarId!);
  }
  return (await patchEvent(env, tech!.calendarId!, ev.id, body)).id;
}

app.post("/api/jobs", async (c) => {
  const job = await c.req.json<Job>();
  const eventId = await syncEvent(c.env, job, undefined);
  await appendRow(c.env, "Jobs", jobRec(job, eventId));
  return c.json({ ok: true, eventId });
});

app.put("/api/jobs/:id", async (c) => {
  const { job, previous } = await c.req.json<{ job: Job; previous?: Job }>();
  const eventId = await syncEvent(c.env, job, previous);
  await upsertRow(c.env, "Jobs", c.req.param("id")!, jobRec(job, eventId));
  return c.json({ ok: true, eventId });
});

app.get("/api/availability", async (c) => {
  const date = c.req.query("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return c.json({ error: "date=YYYY-MM-DD is needed" }, 400);
  const { technicians, leaves } = await lookups(c.env);
  const withCal = technicians.filter((t) => t.calendarId);
  const busy = withCal.length ? await freeBusy(c.env, withCal.map((t) => t.calendarId!), date) : {};
  const hhmm = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: c.env.TIME_ZONE || "Asia/Singapore" });
  const out = await Promise.all(
    technicians.map(async (t) => {
      // On leave if the Leave tab, the old leave_dates cell, or an all-day Leave/MC/Off calendar event says so.
      const onLeave =
        leaves.some((l) => l.status === "active" && l.techId === t.id && l.fromDate <= date && date <= (l.toDate || l.fromDate)) ||
        t.leave.includes(date) ||
        (t.calendarId ? await leaveOn(c.env, t.calendarId, date) : false);
      const blocks = (t.calendarId ? busy[t.calendarId]?.busy ?? [] : []).map((b) => ({ start: hhmm(b.start), end: hhmm(b.end) }));
      // An all-day leave event shows as busy all day; leave it out of the busy list.
      return { techId: t.id, onLeave, busy: onLeave ? [] : blocks.filter((b) => !(b.start === "00:00" && b.end === "00:00")) };
    }),
  );
  return c.json(out);
});

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: err.message }, 500);
});

export default {  fetch: app.fetch,
  /** Cron trigger: reconcile the calendars with the Sheet, only when Google mode is configured. */
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    if (!googleConfigured(env)) {
      console.log("sync skipped: Google mode is off");
      return;
    }
    ctx.waitUntil(
      syncSheetToCalendar(env)
        .then((summary) => console.log("sync (cron)", JSON.stringify(summary)))
        .catch((e) => console.error("sync (cron) failed", e instanceof Error ? e.message.slice(0, 200) : "error")),
    );
  },
};

/**
 * Leave days on each technician's calendar (all-day events titled Leave, MC or Off) from 60 days
 * before today to 180 days after. Events the app created for a Leave row carry a leaveId and are
 * skipped, so the same leave is not listed twice. Best effort: failures give an empty list.
 */
async function calendarLeaveDays(env: Env, technicians: Technician[], leaves: Leave[]) {
  const known = new Set(leaves.map((l) => l.id));
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const from = addDaysISO(today, -60);
  const to = addDaysISO(today, 180);
  const out: { techId: string; date: string }[] = [];
  await Promise.all(
    technicians
      .filter((t) => t.calendarId)
      .map(async (t) => {
        try {
          for (const e of await allDayEvents(env, t.calendarId!, from, to)) {
            if (!LEAVE_TITLE.test(e.summary ?? "")) continue;
            const lid = e.extendedProperties?.private?.leaveId;
            if (lid && known.has(lid)) continue;
            const start = e.start!.date!;
            const endExcl = e.end?.date ?? addDaysISO(start, 1);
            for (let d = start; d < endExcl; d = addDaysISO(d, 1)) out.push({ techId: t.id, date: d });
          }
        } catch (err) {
          console.error("Calendar leave read failed", err);
        }
      }),
  );
  return out;
}
