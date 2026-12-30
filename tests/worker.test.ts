import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import worker from "../worker/index";
const app = { request: (path: string, init: RequestInit, env: unknown) => worker.fetch(new Request("http://localhost" + path, init), env as never) };
import { TABS } from "../worker/google";
import { FakeGoogle } from "./fakeGoogle";

let privateKeyPem = "";
beforeAll(() => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
});

const CLIENTS = [
  [...TABS.Clients],
  ["C001", "Mrs Lim", "+65 9000 0001", "1 Test Road #01-01", "2", "", "", "", ""],
  ["C002", "Ms Liew", "+65 9000 0002", "2 Sample Street #02-02", "3", "", "", "", ""],
];
const TECHS = [
  [...TABS.Technicians],
  ["T1", "Raju", "", "raju@example.com", "#DCE7FB", ""],
  ["T2", "Hafiz", "", "hafiz@example.com", "#FBE3DC", ""],
  ["T3", "Daniel", "", "daniel@example.com", "#DDF2E4", ""],
];
const JOBS_HEADER = [...TABS.Jobs];
const LEAVE_HEADER = [...TABS.Leave];

let g: FakeGoogle;
let env: Record<string, string>;

function setup(opts: { leaveTab?: boolean; thisWeek?: boolean; jobs?: string[][]; leave?: string[][]; techs?: string[][] } = {}) {
  g = new FakeGoogle();
  g.setTab("Clients", CLIENTS);
  g.setTab("Technicians", opts.techs ?? TECHS);
  g.setTab("Jobs", [JOBS_HEADER, ...(opts.jobs ?? [])]);
  if (opts.leaveTab !== false) g.setTab("Leave", [LEAVE_HEADER, ...(opts.leave ?? [])]);
  if (opts.thisWeek) g.setTab("This week", []);
  g.install();
  env = { GOOGLE_SHEET_ID: "sheet123", GOOGLE_CLIENT_EMAIL: "svc@example.iam.gserviceaccount.com", GOOGLE_PRIVATE_KEY: privateKeyPem };
}

async function call(path: string, init?: RequestInit) {
  const res = await app.request(path, { headers: { "content-type": "application/json" }, ...init }, env);
  const text = await res.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    /* plain text, e.g. Hono's 404 */
  }
  return { status: res.status, body: body as any };
}
const post = (path: string, body: unknown) => call(path, { method: "POST", body: JSON.stringify(body) });
const put = (path: string, body: unknown) => call(path, { method: "PUT", body: JSON.stringify(body) });

afterEach(() => g?.uninstall());

const job = (over: Record<string, unknown> = {}) => ({
  id: "IA-2001",
  clientId: "C001",
  date: "2026-12-08",
  start: "10:00",
  durationMins: 120,
  techId: "T1",
  service: "Servicing 2 x split",
  price: 90,
  status: "Booked",
  ...over,
});

describe("mode", () => {
  it("runs in demo mode with no Google secrets", async () => {
    const res = await app.request("/api/config", {}, {});
    expect(await res.json()).toEqual({ mode: "demo" });
  });
  it("runs in Google mode with secrets", async () => {
    setup();
    expect((await call("/api/config")).body).toEqual({ mode: "google" });
  });
});

describe("leave", () => {
  beforeEach(() => setup());

  it("mark on leave adds a Leave row and an all-day calendar event with the leave_id", async () => {
    const r = await post("/api/leave", { id: "LV-001", techId: "T1", fromDate: "2026-12-10", toDate: "2026-12-10", type: "annual", notes: "Family" });
    expect(r.status).toBe(200);
    const rows = g.records("Leave");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      leave_id: "LV-001",
      technician_id: "T1",
      from_date: "2026-12-10",
      to_date: "2026-12-10",
      type: "annual",
      notes: "Family",
      status: "active",
    });
    const evs = g.events("raju@example.com");
    expect(evs).toHaveLength(1);
    expect(evs[0].summary).toBe("Leave");
    expect(evs[0].start).toEqual({ date: "2026-12-10" });
    expect(evs[0].end).toEqual({ date: "2026-12-11" });
    expect(evs[0].extendedProperties?.private?.leaveId).toBe("LV-001");
    expect(rows[0].calendar_event_id).toBe(evs[0].id);
  });

  it("MC leave is titled MC and multi-day leave spans from_date to to_date", async () => {
    await post("/api/leave", { id: "LV-002", techId: "T2", fromDate: "2026-12-14", toDate: "2026-12-16", type: "MC" });
    const evs = g.events("hafiz@example.com");
    expect(evs[0].summary).toBe("MC");
    expect(evs[0].start?.date).toBe("2026-12-14");
    expect(evs[0].end?.date).toBe("2026-12-17");
  });

  it("creates the Leave tab with headers if the Sheet does not have one", async () => {
    g.uninstall();
    setup({ leaveTab: false });
    await post("/api/leave", { id: "LV-001", techId: "T1", fromDate: "2026-12-10", toDate: "2026-12-10", type: "off" });
    expect(g.rows("Leave")[0]).toEqual(LEAVE_HEADER);
    expect(g.records("Leave")[0]).toMatchObject({ leave_id: "LV-001", type: "off" });
    expect(g.events("raju@example.com")[0].summary).toBe("Off");
  });

  it("mark as working cancels the Leave row and deletes the calendar event", async () => {
    await post("/api/leave", { id: "LV-001", techId: "T1", fromDate: "2026-12-10", toDate: "2026-12-10", type: "annual" });
    expect(g.events("raju@example.com")).toHaveLength(1);
    const r = await post("/api/leave/cancel-day", { techId: "T1", date: "2026-12-10" });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, cancelled: ["LV-001"], deletedEvents: 1 });
    expect(g.records("Leave")[0]).toMatchObject({ leave_id: "LV-001", status: "cancelled", calendar_event_id: "" });
    expect(g.events("raju@example.com")).toHaveLength(0);
  });

  it("mark as working also removes a leave event that was added straight in Google Calendar", async () => {
    g.addEvent("hafiz@example.com", { summary: "MC", start: { date: "2026-12-11" }, end: { date: "2026-12-12" } });
    g.addEvent("hafiz@example.com", {
      summary: "Dentist",
      start: { dateTime: "2026-12-11T09:00:00+08:00" },
      end: { dateTime: "2026-12-11T10:00:00+08:00" },
    });
    const r = await post("/api/leave/cancel-day", { techId: "T2", date: "2026-12-11" });
    expect(r.body.deletedEvents).toBe(1);
    expect(g.events("hafiz@example.com").map((e) => e.summary)).toEqual(["Dentist"]);
  });

  it("old leave_dates: mark as working clears the date but keeps the other Technicians columns", async () => {
    g.uninstall();
    setup({
      techs: [
        [...TABS.Technicians],
        ["T1", "Raju", "+65 9000 0011", "raju@example.com", "#DCE7FB", "2026-12-10, 2026-12-24"],
      ],
    });
    const r = await put("/api/technicians/T1", { id: "T1", name: "Changed", leave: ["2026-12-24"] });
    expect(r.status).toBe(200);
    expect(g.records("Technicians")[0]).toEqual({
      technician_id: "T1",
      name: "Raju",
      phone: "+65 9000 0011",
      calendar_id: "raju@example.com",
      colour: "#DCE7FB",
      leave_dates: "2026-12-24",
    });
  });
});

describe("availability with leave", () => {
  it("is on leave from the Leave tab, old leave_dates, or an all-day calendar event, counted once", async () => {
    setup({
      leave: [["LV-001", "T1", "2026-12-09", "2026-12-10", "annual", "", "evA", "active"]],
      techs: [
        [...TABS.Technicians],
        ["T1", "Raju", "", "raju@example.com", "", ""],
        ["T2", "Hafiz", "", "hafiz@example.com", "", "2026-12-10"],
        ["T3", "Daniel", "", "daniel@example.com", "", ""],
      ],
    });
    // Raju's leave also sits on his calendar (the event the app made for LV-001): still one leave.
    g.addEvent("raju@example.com", { id: "evA", summary: "Leave", start: { date: "2026-12-09" }, end: { date: "2026-12-11" }, extendedProperties: { private: { leaveId: "LV-001" } } });
    // Daniel's leave only exists as a calendar event.
    g.addEvent("daniel@example.com", { summary: "Off", start: { date: "2026-12-10" }, end: { date: "2026-12-11" } });

    const r = await call("/api/availability?date=2026-12-10");
    const byId = Object.fromEntries(r.body.map((x: { techId: string }) => [x.techId, x]));
    expect(byId.T1.onLeave).toBe(true);
    expect(byId.T2.onLeave).toBe(true);
    expect(byId.T3.onLeave).toBe(true);

    const data = await call("/api/data");
    expect(data.body.leaves).toHaveLength(1);
    expect(data.body.leaves[0]).toMatchObject({ id: "LV-001", techId: "T1", fromDate: "2026-12-09", toDate: "2026-12-10", status: "active" });
    // Calendar-only leave is passed to the app; events tied to a Leave row are not repeated.
    const cal = data.body.calendarLeave as { techId: string; date: string }[];
    expect(cal).toContainEqual({ techId: "T3", date: "2026-12-10" });
    expect(cal.filter((c) => c.techId === "T1")).toHaveLength(0);
  });

  it("cancelled Leave rows do not count", async () => {
    setup({ leave: [["LV-001", "T1", "2026-12-10", "2026-12-10", "annual", "", "", "cancelled"]] });
    const r = await call("/api/availability?date=2026-12-10");
    expect(r.body.find((x: { techId: string }) => x.techId === "T1").onLeave).toBe(false);
  });

  it("a Sheet without a Leave tab still loads", async () => {
    setup({ leaveTab: false, thisWeek: true });
    const data = await call("/api/data");
    expect(data.status).toBe(200);
    expect(data.body.leaves).toEqual([]);
    expect(g.tabs.has("Leave")).toBe(true);
  });
});

describe("This week tab", () => {
  it("is created with formulas only when missing", async () => {
    setup();
    await call("/api/data");
    const rows = g.rows("This week");
    expect(rows.length).toBeGreaterThan(90);
    const formulas = rows.flat().filter((c) => c.startsWith("="));
    expect(formulas.some((f) => f.includes("FILTER(") && f.includes("Jobs!"))).toBe(true);
    expect(formulas.some((f) => f.includes("Leave!"))).toBe(true);
    const put = g.calls.find((c) => c.method === "PUT" && decodeURIComponent(c.url).includes("'This week'"));
    expect(put?.url).toContain("valueInputOption=USER_ENTERED");
  });
});

describe("job sync", () => {
  beforeEach(() => setup());

  it("create: adds the Jobs row and a calendar event sharing the job ID", async () => {
    const r = await post("/api/jobs", job());
    expect(r.status).toBe(200);
    const rows = g.records("Jobs");
    expect(rows).toHaveLength(1);
    const evs = g.events("raju@example.com");
    expect(evs).toHaveLength(1);
    expect(rows[0].calendar_event_id).toBe(evs[0].id);
    expect(evs[0].extendedProperties?.private?.jobId).toBe("IA-2001");
    expect(evs[0].start?.dateTime).toBe("2026-12-08T10:00:00");
    expect(evs[0].end?.dateTime).toBe("2026-12-08T12:00:00");
    expect(evs[0].summary).toContain("Mrs Lim");
  });

  it("drag: moving a job to a new time and day updates the same event", async () => {
    await post("/api/jobs", job());
    const before = job();
    const after = job({ date: "2026-12-09", start: "14:30" });
    await put("/api/jobs/IA-2001", { job: after, previous: before });
    const evs = g.events("raju@example.com");
    expect(evs).toHaveLength(1);
    expect(evs[0].start?.dateTime).toBe("2026-12-09T14:30:00");
    const rows = g.records("Jobs");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ date: "2026-12-09", start: "14:30" });
  });

  it("change technician: moves the event to the new technician's calendar", async () => {
    await post("/api/jobs", job());
    await put("/api/jobs/IA-2001", { job: job({ techId: "T2" }), previous: job() });
    expect(g.events("raju@example.com")).toHaveLength(0);
    expect(g.events("hafiz@example.com")).toHaveLength(1);
    expect(g.records("Jobs")[0].technician_id).toBe("T2");
    expect(g.calls.some((c) => c.url.includes("/move?") && decodeURIComponent(c.url).includes("destination=hafiz"))).toBe(true);
  });

  it("unschedule: clearing the date and time deletes the event", async () => {
    await post("/api/jobs", job());
    await put("/api/jobs/IA-2001", { job: job({ date: undefined, start: undefined, status: "To schedule" }), previous: job() });
    expect(g.events("raju@example.com")).toHaveLength(0);
    expect(g.records("Jobs")[0]).toMatchObject({ date: "", start: "", status: "To schedule", calendar_event_id: "" });
  });

  it("status and paid: status and paid_at are written to the row and the event", async () => {
    await post("/api/jobs", job());
    await put("/api/jobs/IA-2001", { job: job({ status: "Done" }), previous: job() });
    expect(g.records("Jobs")[0].status).toBe("Done");
    expect(g.events("raju@example.com")[0].description).toContain("Status: Done");
    await put("/api/jobs/IA-2001", { job: job({ status: "Paid", paidAt: "2026-12-09" }), previous: job({ status: "Done" }) });
    expect(g.records("Jobs")[0]).toMatchObject({ status: "Paid", paid_at: "2026-12-09" });
    expect(g.events("raju@example.com")).toHaveLength(1);
  });
});
