/**
 * Google Sheets and Calendar over plain REST, for Cloudflare Workers.
 * The googleapis Node library does not run on Workers, so we sign the service-account
 * JWT ourselves with Web Crypto and call the REST endpoints with fetch.
 */

export interface GoogleEnv {
  GOOGLE_SHEET_ID?: string;
  /** Whole service-account key JSON (secret). Or use the two secrets below. */
  GOOGLE_SERVICE_ACCOUNT_JSON?: string;
  GOOGLE_CLIENT_EMAIL?: string;
  GOOGLE_PRIVATE_KEY?: string;
  /** IANA time zone for calendar events. Defaults to Asia/Singapore. */
  TIME_ZONE?: string;
}

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/calendar"].join(" ");

export function googleConfigured(env: GoogleEnv): boolean {
  return Boolean(env.GOOGLE_SHEET_ID && (env.GOOGLE_SERVICE_ACCOUNT_JSON || (env.GOOGLE_CLIENT_EMAIL && env.GOOGLE_PRIVATE_KEY)));
}

function credentials(env: GoogleEnv): { email: string; key: string } {
  if (env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    const j = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON) as { client_email: string; private_key: string };
    return { email: j.client_email, key: j.private_key };
  }
  return { email: env.GOOGLE_CLIENT_EMAIL!, key: env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n") };
}

const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
};

async function importKey(pem: string) {
  const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

let cached: { token: string; exp: number } | null = null;

export async function accessToken(env: GoogleEnv): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const { email, key } = credentials(env);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: email, scope: SCOPES, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", await importKey(key), new TextEncoder().encode(`${header}.${claims}`));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claims}.${b64url(sig)}` }),
  });
  if (!res.ok) throw new Error(`Google token error ${res.status}: ${await res.text()}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: now + j.expires_in };
  return j.access_token;
}

export async function gfetch<T = unknown>(env: GoogleEnv, url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { authorization: `Bearer ${await accessToken(env)}`, "content-type": "application/json", ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`Google API ${res.status} on ${new URL(url).pathname}: ${await res.text()}`);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/* ------------------------------ Sheets ------------------------------ */

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";

export const TABS = {
  Clients: ["client_id", "name", "phone", "address", "units", "contract", "renewal_date", "created_at", "notes"],
  Jobs: [
    "job_id",
    "client_id",
    "date",
    "start",
    "duration_mins",
    "technician_id",
    "service",
    "price",
    "status",
    "last_service",
    "next_visit",
    "notes",
    "invoice_no",
    "invoice_sent_at",
    "paid_at",
    "calendar_event_id",
  ],
  Technicians: ["technician_id", "name", "phone", "calendar_id", "colour", "leave_dates"],
  // The master list for leave. leave_dates on Technicians is kept only so old Sheets still work.
  Leave: ["leave_id", "technician_id", "from_date", "to_date", "type", "notes", "calendar_event_id", "status"],
  "This week": [],
} as const;

/** Tabs the app can create if they are missing (the Leave tab, and the formula-only This week tab). */
export const OPTIONAL_TABS: Tab[] = ["Leave"];
export type Tab = keyof typeof TABS;

const colLetter = (n: number) => String.fromCharCode(64 + n); // fine up to Z


/** Accepts 2026-12-08, 8/12/2026 (day first) or 08/12/2026, and 9:00 or 09:00, so hand-edited cells still work. */
export function normDate(v: string): string {
  if (!v) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return v;
}
export function normTime(v: string): string {
  const m = v?.match(/^(\d{1,2}):(\d{2})/);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
}

export async function sheetTabs(env: GoogleEnv): Promise<{ sheetId: number; title: string }[]> {
  const r = await gfetch<{ sheets: { properties: { sheetId: number; title: string } }[] }>(
    env,
    `${SHEETS}/${env.GOOGLE_SHEET_ID}?fields=sheets.properties(sheetId,title)`,
  );
  return r.sheets.map((x) => x.properties);
}

export async function addTab(env: GoogleEnv, title: string) {
  await gfetch(env, `${SHEETS}/${env.GOOGLE_SHEET_ID}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: [{ addSheet: { properties: { title } } }] }),
  });
}

export async function writeCells(env: GoogleEnv, range: string, values: string[][], formulas = false) {
  await gfetch(env, `${SHEETS}/${env.GOOGLE_SHEET_ID}/values/${encodeURIComponent(range)}?valueInputOption=${formulas ? "USER_ENTERED" : "RAW"}`, {
    method: "PUT",
    body: JSON.stringify({ values }),
  });
}

const REQUIRED_TABS: Tab[] = ["Clients", "Jobs", "Technicians"];
const DATA_TABS: Tab[] = [...REQUIRED_TABS, ...OPTIONAL_TABS];

/**
 * Reads the data tabs. Leave is optional: a Sheet made before the Leave tab existed still loads.
 * Returns which optional tabs exist so callers know whether to create them.
 */
export async function readAll(env: GoogleEnv) {
  const present = new Set((await sheetTabs(env)).map((t) => t.title));
  const wanted = DATA_TABS;
  const fetchTabs = wanted.filter((t) => present.has(t));
  const ranges = fetchTabs.map((t) => `ranges=${encodeURIComponent(`'${t}'!A2:${colLetter(TABS[t].length)}`)}`).join("&");
  const r = fetchTabs.length
    ? await gfetch<{ valueRanges: { values?: string[][] }[] }>(env, `${SHEETS}/${env.GOOGLE_SHEET_ID}/values:batchGet?${ranges}`)
    : { valueRanges: [] };
  const out = {} as Record<Tab, Record<string, string>[]>;
  for (const t of wanted) out[t] = [];
  fetchTabs.forEach((t, i) => {
    out[t] = (r.valueRanges[i]?.values ?? []).filter((row) => row[0]).map((row) => Object.fromEntries(TABS[t].map((c, k) => [c, row[k] ?? ""])));
  });
  return { data: out, present };
}

function toRow(tab: Tab, rec: Record<string, string | number | undefined>) {
  return TABS[tab].map((c) => (rec[c] === undefined || rec[c] === null ? "" : String(rec[c])));
}

export async function appendRow(env: GoogleEnv, tab: Tab, rec: Record<string, string | number | undefined>) {
  await gfetch(env, `${SHEETS}/${env.GOOGLE_SHEET_ID}/values/${encodeURIComponent(`${tab}!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: "POST",
    body: JSON.stringify({ values: [toRow(tab, rec)] }),
  });
}

/** Finds the row by the ID in column A and overwrites it. Appends if it is not there. */
export async function upsertRow(env: GoogleEnv, tab: Tab, id: string, rec: Record<string, string | number | undefined>) {
  const ids = await gfetch<{ values?: string[][] }>(env, `${SHEETS}/${env.GOOGLE_SHEET_ID}/values/${encodeURIComponent(`${tab}!A:A`)}`);
  const idx = (ids.values ?? []).findIndex((r) => r[0] === id);
  if (idx < 1) return appendRow(env, tab, rec);
  const row = idx + 1;
  await gfetch(env, `${SHEETS}/${env.GOOGLE_SHEET_ID}/values/${encodeURIComponent(`${tab}!A${row}:${colLetter(TABS[tab].length)}${row}`)}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [toRow(tab, rec)] }),
  });
}

/* ------------------------------ Calendar ------------------------------ */

const CAL = "https://www.googleapis.com/calendar/v3";

export interface CalEvent {
  id: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  extendedProperties?: { private?: Record<string, string> };
}

/** Finds the event for a job by its shared job ID, stored in a private extended property. */
export async function findJobEvent(env: GoogleEnv, calendarId: string, jobId: string): Promise<CalEvent | undefined> {
  const r = await gfetch<{ items?: CalEvent[] }>(
    env,
    `${CAL}/calendars/${encodeURIComponent(calendarId)}/events?privateExtendedProperty=${encodeURIComponent(`jobId=${jobId}`)}&showDeleted=false&maxResults=5`,
  );
  return r.items?.[0];
}

export function eventBody(
  env: GoogleEnv,
  job: { id: string; date: string; start: string; durationMins: number; service: string; status: string; notes?: string },
  client: { name: string; address: string; phone: string },
  techName: string,
) {
  const tz = env.TIME_ZONE || "Asia/Singapore";
  const [h, m] = job.start.split(":").map(Number);
  const endM = h * 60 + m + job.durationMins;
  const end = `${String(Math.floor(endM / 60)).padStart(2, "0")}:${String(endM % 60).padStart(2, "0")}`;
  return {
    summary: `${job.service.includes("chemical") ? "Chemical wash" : "Servicing"}, ${client.name}`,
    location: client.address,
    description: `Job ${job.id}\n${job.service}\nTechnician: ${techName}\nCustomer phone: ${client.phone}\nStatus: ${job.status}${job.notes ? `\nNotes: ${job.notes}` : ""}`,
    start: { dateTime: `${job.date}T${job.start}:00`, timeZone: tz },
    end: { dateTime: `${job.date}T${end}:00`, timeZone: tz },
    extendedProperties: { private: { jobId: job.id } },
  };
}

export async function insertEvent(env: GoogleEnv, calendarId: string, body: object) {
  return gfetch<CalEvent>(env, `${CAL}/calendars/${encodeURIComponent(calendarId)}/events`, { method: "POST", body: JSON.stringify(body) });
}
export async function patchEvent(env: GoogleEnv, calendarId: string, eventId: string, body: object) {
  return gfetch<CalEvent>(env, `${CAL}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}
export async function moveEvent(env: GoogleEnv, fromCal: string, eventId: string, toCal: string) {
  return gfetch<CalEvent>(
    env,
    `${CAL}/calendars/${encodeURIComponent(fromCal)}/events/${encodeURIComponent(eventId)}/move?destination=${encodeURIComponent(toCal)}`,
    { method: "POST" },
  );
}
export async function deleteEvent(env: GoogleEnv, calendarId: string, eventId: string) {
  return gfetch(env, `${CAL}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, { method: "DELETE" });
}

/** Busy times per calendar for one day (Singapore time). */
export async function freeBusy(env: GoogleEnv, calendarIds: string[], date: string) {
  const r = await gfetch<{ calendars: Record<string, { busy: { start: string; end: string }[] }> }>(env, `${CAL}/freeBusy`, {
    method: "POST",
    body: JSON.stringify({
      timeMin: `${date}T00:00:00+08:00`,
      timeMax: `${date}T23:59:59+08:00`,
      timeZone: env.TIME_ZONE || "Asia/Singapore",
      items: calendarIds.map((id) => ({ id })),
    }),
  });
  return r.calendars;
}

export const LEAVE_TITLE = /\bleave\b|\bmc\b|\boff\b/i;

/** All-day events on a calendar between two dates (inclusive). */
export async function allDayEvents(env: GoogleEnv, calendarId: string, fromDate: string, toDate: string): Promise<CalEvent[]> {
  const r = await gfetch<{ items?: CalEvent[] }>(
    env,
    `${CAL}/calendars/${encodeURIComponent(calendarId)}/events?timeMin=${encodeURIComponent(`${fromDate}T00:00:00+08:00`)}&timeMax=${encodeURIComponent(`${toDate}T23:59:59+08:00`)}&singleEvents=true&maxResults=250`,
  );
  return (r.items ?? []).filter((e) => e.start?.date);
}

/** All-day events whose title mentions leave, e.g. "Leave", "MC" or "Off", count as leave. */
export async function leaveOn(env: GoogleEnv, calendarId: string, date: string): Promise<boolean> {
  return (await allDayEvents(env, calendarId, date, date)).some((e) => LEAVE_TITLE.test(e.summary ?? ""));
}

/* ------------------------------ Leave ------------------------------ */

export function addDaysISO(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** All-day event for a leave row. Google all-day end dates are exclusive, so the end is the day after to_date. */
export function leaveEventBody(
  leave: { id: string; fromDate: string; toDate: string; type: string; notes?: string },
  techName: string,
) {
  const title = leave.type.toLowerCase() === "mc" ? "MC" : leave.type.toLowerCase() === "off" ? "Off" : "Leave";
  return {
    summary: title,
    description: `${techName} on ${title === "MC" ? "MC" : title.toLowerCase()}\nLeave ${leave.id}${leave.notes ? `\n${leave.notes}` : ""}`,
    start: { date: leave.fromDate },
    end: { date: addDaysISO(leave.toDate, 1) },
    transparency: "opaque",
    extendedProperties: { private: { leaveId: leave.id } },
  };
}
