import { Hono } from "hono";
import {
  appendRow,
  deleteEvent,
  eventBody,
  findJobEvent,
  freeBusy,
  googleConfigured,
  insertEvent,
  leaveOn,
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
  const all = await readAll(env);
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
  return { technicians, clients, jobs, eventIds: Object.fromEntries(all.Jobs.map((r) => [r.job_id, r.calendar_event_id])) };
}

app.get("/api/data", async (c) => {
  const { technicians, clients, jobs } = await lookups(c.env);
  return c.json({ technicians, clients, jobs });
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

app.put("/api/technicians/:id", async (c) => {
  const t = await c.req.json<Technician>();
  await upsertRow(c.env, "Technicians", t.id, {
    technician_id: t.id,
    name: t.name,
    phone: t.phone,
    calendar_id: t.calendarId,
    colour: t.colour,
    leave_dates: t.leave.join(", "),
  });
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
  const { technicians } = await lookups(c.env);
  const withCal = technicians.filter((t) => t.calendarId);
  const busy = withCal.length ? await freeBusy(c.env, withCal.map((t) => t.calendarId!), date) : {};
  const hhmm = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: c.env.TIME_ZONE || "Asia/Singapore" });
  const out = await Promise.all(
    technicians.map(async (t) => {
      const onLeave = t.leave.includes(date) || (t.calendarId ? await leaveOn(c.env, t.calendarId, date) : false);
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

export default app;
