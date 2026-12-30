import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import worker from "../worker/index";
import { TABS, addDaysISO } from "../worker/google";
import { syncSheetToCalendar } from "../worker/sync";
import { FakeGoogle } from "./fakeGoogle";

let pem = "";
beforeAll(() => {
  pem = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
});

const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
const tomorrow = addDaysISO(today, 1);
const dayAfter = addDaysISO(today, 2);

const CLIENTS = [[...TABS.Clients], ["C001", "Mrs Lim", "+65 9000 0001", "1 Test Road #01-01", "2", "", "", "", ""]];
const TECHS = [
  [...TABS.Technicians],
  ["T1", "Raju", "", "cal-raju", "", ""],
  ["T2", "Hafiz", "", "cal-hafiz", "", ""],
];

let g: FakeGoogle;
let env: Record<string, string>;
function setup(jobs: string[][] = [], leave: string[][] = []) {
  g = new FakeGoogle();
  g.setTab("Clients", CLIENTS);
  g.setTab("Technicians", TECHS);
  g.setTab("Jobs", [[...TABS.Jobs], ...jobs]);
  g.setTab("Leave", [[...TABS.Leave], ...leave]);
  g.install();
  env = { GOOGLE_SHEET_ID: "sheet123", GOOGLE_CLIENT_EMAIL: "svc@example.iam.gserviceaccount.com", GOOGLE_PRIVATE_KEY: pem };
}
afterEach(() => g?.uninstall());

const jobRow = (o: Partial<Record<string, string>> = {}) => {
  const r: Record<string, string> = {
    job_id: "IA-TEST1", client_id: "C001", date: tomorrow, start: "10:00", duration_mins: "90", technician_id: "T2",
    service: "2 x split", price: "160", status: "Booked", notes: "Sync test, please ignore", calendar_event_id: "", ...o,
  };
  return TABS.Jobs.map((h) => r[h] ?? "");
};
const jobRec = (id = "IA-TEST1") => g.records("Jobs").find((r) => r.job_id === id)!;
const allEvents = () => [...g.calendars.values()].flat();
const writes = () => g.calls.filter((c) => c.method !== "GET" && !c.url.includes("oauth2")).length;

describe("Sheet-to-Calendar sync", () => {
  it("create: a row added straight in the Sheet gets an event, and calendar_event_id is written back", async () => {
    setup([jobRow()]);
    const s = await syncSheetToCalendar(env);
    expect(s.jobs.created).toBe(1);
    const evs = g.events("cal-hafiz");
    expect(evs).toHaveLength(1);
    expect(evs[0].extendedProperties?.private?.jobId).toBe("IA-TEST1");
    expect(evs[0].start?.dateTime).toBe(tomorrow + "T10:00:00");
    expect(evs[0].end?.dateTime).toBe(tomorrow + "T11:30:00");
    expect(jobRec().calendar_event_id).toBe(evs[0].id);
  });

  it("move: changing the time or day in the Sheet moves the same event", async () => {
    setup([jobRow()]);
    await syncSheetToCalendar(env);
    const id = g.events("cal-hafiz")[0].id;
    g.rows("Jobs")[1][2] = dayAfter;
    g.rows("Jobs")[1][3] = "14:00";
    const s = await syncSheetToCalendar(env);
    expect(s.jobs.updated).toBe(1);
    expect(s.jobs.created).toBe(0);
    expect(g.events("cal-hafiz")).toHaveLength(1);
    expect(g.events("cal-hafiz")[0].id).toBe(id);
    expect(g.events("cal-hafiz")[0].start?.dateTime).toBe(dayAfter + "T14:00:00");
    expect(g.events("cal-hafiz")[0].end?.dateTime).toBe(dayAfter + "T15:30:00");
  });

  it("technician change: moves the event to the new technician's calendar", async () => {
    setup([jobRow()]);
    await syncSheetToCalendar(env);
    g.rows("Jobs")[1][5] = "T1";
    const s = await syncSheetToCalendar(env);
    expect(s.jobs.moved).toBe(1);
    expect(g.events("cal-hafiz")).toHaveLength(0);
    expect(g.events("cal-raju")).toHaveLength(1);
    expect(jobRec().calendar_event_id).toBe(g.events("cal-raju")[0].id);
  });

  it("matches by jobId when calendar_event_id is blank, without creating a duplicate", async () => {
    setup([jobRow()]);
    await syncSheetToCalendar(env);
    g.rows("Jobs")[1][15] = "";
    const s = await syncSheetToCalendar(env);
    expect(s.jobs.created).toBe(0);
    expect(allEvents()).toHaveLength(1);
    expect(jobRec().calendar_event_id).toBe(g.events("cal-hafiz")[0].id);
  });

  it("cancel: a cancelled status deletes the event and clears calendar_event_id", async () => {
    setup([jobRow()]);
    await syncSheetToCalendar(env);
    g.rows("Jobs")[1][8] = "Cancelled";
    const s = await syncSheetToCalendar(env);
    expect(s.jobs.deleted).toBe(1);
    expect(allEvents()).toHaveLength(0);
    expect(jobRec().calendar_event_id).toBe("");
  });

  it("removed row: deletes the app-created event for a job no longer in the Sheet", async () => {
    setup([jobRow()]);
    await syncSheetToCalendar(env);
    g.setTab("Jobs", [[...TABS.Jobs]]);
    const s = await syncSheetToCalendar(env);
    expect(s.jobs.deleted).toBe(1);
    expect(allEvents()).toHaveLength(0);
  });

  it("leaves events that were not created by the app (no jobId) alone", async () => {
    setup([]);
    g.addEvent("cal-raju", { summary: "Dentist", start: { dateTime: tomorrow + "T09:00:00+08:00" }, end: { dateTime: tomorrow + "T10:00:00+08:00" } });
    await syncSheetToCalendar(env);
    expect(g.events("cal-raju")).toHaveLength(1);
  });

  it("idempotent: a second run makes no writes and no duplicates", async () => {
    setup([jobRow(), jobRow({ job_id: "IA-TEST2", technician_id: "T1", start: "09:00" })], [["L1", "T1", dayAfter, dayAfter, "MC", "", "", "active"]]);
    await syncSheetToCalendar(env);
    const before = writes();
    const s = await syncSheetToCalendar(env);
    expect(writes()).toBe(before);
    expect(s.jobs.created + s.jobs.updated + s.jobs.moved + s.jobs.deleted).toBe(0);
    expect(s.leave.created + s.leave.updated + s.leave.moved + s.leave.deleted).toBe(0);
    expect(s.sheetCellsWritten).toBe(0);
    expect(allEvents()).toHaveLength(3);
  });

  it("skips jobs older than 30 days", async () => {
    setup([jobRow({ date: addDaysISO(today, -45) })]);
    const s = await syncSheetToCalendar(env);
    expect(s.jobs.skippedOld).toBe(1);
    expect(allEvents()).toHaveLength(0);
  });

  it("leave: creates, updates, cancels and removes all-day leave events", async () => {
    setup([], [["L1", "T1", tomorrow, dayAfter, "annual", "", "", "active"]]);
    let s = await syncSheetToCalendar(env);
    expect(s.leave.created).toBe(1);
    let ev = g.events("cal-raju")[0];
    expect(ev.summary).toBe("Leave");
    expect(ev.start?.date).toBe(tomorrow);
    expect(ev.end?.date).toBe(addDaysISO(dayAfter, 1));
    expect(ev.extendedProperties?.private?.leaveId).toBe("L1");
    expect(g.records("Leave")[0].calendar_event_id).toBe(ev.id);

    g.rows("Leave")[1][4] = "MC";
    s = await syncSheetToCalendar(env);
    expect(s.leave.updated).toBe(1);
    expect(g.events("cal-raju")[0].summary).toBe("MC");

    g.rows("Leave")[1][7] = "cancelled";
    s = await syncSheetToCalendar(env);
    expect(s.leave.deleted).toBe(1);
    expect(g.events("cal-raju")).toHaveLength(0);
    expect(g.records("Leave")[0].calendar_event_id).toBe("");

    g.rows("Leave")[1][7] = "active";
    await syncSheetToCalendar(env);
    expect(g.events("cal-raju")).toHaveLength(1);
    g.setTab("Leave", [[...TABS.Leave]]);
    s = await syncSheetToCalendar(env);
    expect(s.leave.deleted).toBe(1);
    expect(g.events("cal-raju")).toHaveLength(0);
  });

  it("POST /api/sync runs the reconcile in Google mode and is off in demo mode", async () => {
    setup([jobRow()]);
    const res = await worker.fetch(new Request("http://localhost/api/sync", { method: "POST" }), env as never);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; summary: { jobs: { created: number } } };
    expect(body.ok).toBe(true);
    expect(body.summary.jobs.created).toBe(1);
    const demo = await worker.fetch(new Request("http://localhost/api/sync", { method: "POST" }), {} as never);
    expect(demo.status).toBe(404);
  });

  it("cron does nothing without Google secrets", async () => {
    setup([jobRow()]);
    const pending: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {} };
    await worker.scheduled({} as never, {} as never, ctx as never);
    expect(pending).toHaveLength(0);
    expect(g.calls).toHaveLength(0);
    await worker.scheduled({} as never, env as never, ctx as never);
    await Promise.all(pending);
    expect(g.events("cal-hafiz")).toHaveLength(1);
  });
});
