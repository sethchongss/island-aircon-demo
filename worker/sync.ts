/**
 * Sheet-first sync: the Google Sheet is the master record. The WhatsApp agent (or a person)
 * writes bookings, changes, cancellations and leave straight into the Sheet, and this reconcile
 * brings each technician's Google Calendar in line with it. It runs on a cron trigger and on
 * POST /api/sync. Running it twice changes nothing the second time.
 */
import {
  addDaysISO,
  deleteEvent,
  eventBody,
  gfetch,
  insertEvent,
  leaveEventBody,
  moveEvent,
  normDate,
  normTime,
  patchEvent,
  sheetTabs,
  type CalEvent,
  type GoogleEnv,
} from "./google";

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const CAL = "https://www.googleapis.com/calendar/v3";

/** Jobs and leave dated more than this many days ago are left alone. */
export const PAST_DAYS = 30;

export interface SyncSummary {
  jobs: { checked: number; created: number; updated: number; moved: number; deleted: number; duplicatesRemoved: number; skippedOld: number; unchanged: number };
  leave: { checked: number; created: number; updated: number; moved: number; deleted: number; duplicatesRemoved: number; unchanged: number };
  sheetCellsWritten: number;
  errors: number;
  ms: number;
}

interface Row {
  rowNum: number; // 1-based sheet row
  rec: Record<string, string>;
}

const todaySG = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
const colLetter = (n: number) => String.fromCharCode(64 + n);
const isCancelled = (s: string) => /^cancel/i.test((s ?? "").trim());

/** Reads a tab with row numbers, and finds a column by its header. */
async function readTab(env: GoogleEnv, tab: string): Promise<{ rows: Row[]; col: (name: string) => number; header: string[] } | null> {
  const r = await gfetch<{ values?: string[][] }>(env, `${SHEETS}/${env.GOOGLE_SHEET_ID}/values/${encodeURIComponent(`'${tab}'!A1:Z`)}`);
  const [header = [], ...rest] = r.values ?? [];
  const rows = rest.map((row, i) => ({ rowNum: i + 2, rec: Object.fromEntries(header.map((h, k) => [h.trim(), row[k] ?? ""])) })).filter((x) => x.rec[header[0]?.trim()]);
  return { rows, header, col: (name) => header.findIndex((h) => h.trim() === name) };
}

interface ListedEvent extends CalEvent {
  description?: string;
  location?: string;
  summary?: string;
  status?: string;
}

/** Every event on a calendar from `from` onwards, following page tokens. */
async function listEvents(env: GoogleEnv, calendarId: string, from: string): Promise<ListedEvent[]> {
  const out: ListedEvent[] = [];
  let pageToken = "";
  do {
    const q = new URLSearchParams({ timeMin: `${from}T00:00:00+08:00`, singleEvents: "true", maxResults: "2500", showDeleted: "false" });
    if (pageToken) q.set("pageToken", pageToken);
    const r = await gfetch<{ items?: ListedEvent[]; nextPageToken?: string }>(env, `${CAL}/calendars/${encodeURIComponent(calendarId)}/events?${q}`);
    out.push(...(r.items ?? []));
    pageToken = r.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

/** Local date and HH:MM of an event start or end, in Singapore time, whatever offset Google returns. */
function localParts(t?: { dateTime?: string; date?: string }): { date: string; time: string } {
  if (!t) return { date: "", time: "" };
  if (t.date) return { date: t.date, time: "" };
  if (!t.dateTime) return { date: "", time: "" };
  // Event bodies we send carry no offset (Singapore local time); Google returns an offset.
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(t.dateTime)) return { date: t.dateTime.slice(0, 10), time: t.dateTime.slice(11, 16) };
  const d = new Date(t.dateTime);
  const sg = new Date(d.getTime() + 8 * 3600 * 1000).toISOString();
  return { date: sg.slice(0, 10), time: sg.slice(11, 16) };
}

type Located = { cal: string; ev: ListedEvent };

export async function syncSheetToCalendar(env: GoogleEnv): Promise<SyncSummary> {
  const t0 = Date.now();
  const s: SyncSummary = {
    jobs: { checked: 0, created: 0, updated: 0, moved: 0, deleted: 0, duplicatesRemoved: 0, skippedOld: 0, unchanged: 0 },
    leave: { checked: 0, created: 0, updated: 0, moved: 0, deleted: 0, duplicatesRemoved: 0, unchanged: 0 },
    sheetCellsWritten: 0,
    errors: 0,
    ms: 0,
  };
  const today = todaySG();
  const cutoff = addDaysISO(today, -PAST_DAYS);

  const tabs = new Set((await sheetTabs(env)).map((t) => t.title));
  const jobsTab = await readTab(env, "Jobs");
  const techTab = await readTab(env, "Technicians");
  const clientsTab = tabs.has("Clients") ? await readTab(env, "Clients") : null;
  const leaveTab = tabs.has("Leave") ? await readTab(env, "Leave") : null;
  if (!jobsTab || !techTab) throw new Error("Jobs or Technicians tab is missing");

  const techs = techTab.rows.map((r) => ({ id: r.rec.technician_id, name: r.rec.name, calendarId: (r.rec.calendar_id ?? "").trim() }));
  const techById = new Map(techs.map((t) => [t.id, t]));
  const clients = new Map((clientsTab?.rows ?? []).map((r) => [r.rec.client_id, { name: r.rec.name, address: r.rec.address, phone: r.rec.phone }]));
  const calendars = [...new Set(techs.map((t) => t.calendarId).filter(Boolean))];

  // One listing per technician calendar, then index app-created events by jobId / leaveId.
  const jobEvents = new Map<string, Located[]>();
  const leaveEvents = new Map<string, Located[]>();
  const listed = await Promise.all(calendars.map(async (cal) => ({ cal, items: await listEvents(env, cal, cutoff) })));
  for (const { cal, items } of listed) {
    for (const ev of items) {
      const p = ev.extendedProperties?.private ?? {};
      if (p.jobId) jobEvents.set(p.jobId, [...(jobEvents.get(p.jobId) ?? []), { cal, ev }]);
      if (p.leaveId) leaveEvents.set(p.leaveId, [...(leaveEvents.get(p.leaveId) ?? []), { cal, ev }]);
    }
  }

  const writes: { range: string; values: string[][] }[] = [];
  const jobsEventCol = jobsTab.col("calendar_event_id");
  const leaveEventCol = leaveTab ? leaveTab.col("calendar_event_id") : -1;
  const queueWrite = (tab: string, col: number, rowNum: number, value: string) => {
    if (col < 0) return;
    writes.push({ range: `'${tab}'!${colLetter(col + 1)}${rowNum}`, values: [[value]] });
  };
  const safe = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      s.errors++;
      console.error("Sync step failed", e instanceof Error ? e.message.slice(0, 200) : "error");
    }
  };

  /* ---------------- Jobs ---------------- */
  const seenJobs = new Set<string>();
  for (const { rowNum, rec } of jobsTab.rows) {
    const id = rec.job_id.trim();
    if (seenJobs.has(id)) continue;
    seenJobs.add(id);
    const date = normDate(rec.date);
    const found = jobEvents.get(id) ?? [];
    if (date && date < cutoff) {
      s.jobs.skippedOld++;
      continue;
    }
    s.jobs.checked++;
    const start = normTime(rec.start);
    const tech = techById.get((rec.technician_id ?? "").trim());
    const scheduled = Boolean(date && start && tech?.calendarId);
    const cancelled = isCancelled(rec.status);

    if (cancelled || !scheduled) {
      // Cancelled, or no longer dated, timed and assigned: remove its app-created events.
      if (!found.length) {
        if (rec.calendar_event_id) queueWrite("Jobs", jobsEventCol, rowNum, "");
        s.jobs.unchanged++;
        continue;
      }
      await safe(async () => {
        for (const f of found) await deleteEvent(env, f.cal, f.ev.id);
        s.jobs.deleted += found.length;
        if (rec.calendar_event_id) queueWrite("Jobs", jobsEventCol, rowNum, "");
      });
      continue;
    }

    const duration = Number(rec.duration_mins) || 90;
    const client = clients.get(rec.client_id) ?? { name: rec.client_id || "Customer", address: "", phone: "" };
    const body = eventBody(env, { id, date, start, durationMins: duration, service: rec.service ?? "", status: rec.status ?? "", notes: rec.notes || undefined }, client, tech!.name);
    const wantCal = tech!.calendarId;

    // Prefer an event already on the right calendar, so duplicates are cleaned up around it.
    const keep = found.find((f) => f.cal === wantCal) ?? found[0];
    const extras = found.filter((f) => f !== keep);

    await safe(async () => {
      let current = keep;
      let changed = false;
      if (!current) {
        const ev = await insertEvent(env, wantCal, body);
        current = { cal: wantCal, ev };
        s.jobs.created++;
        changed = true;
      } else {
        if (current.cal !== wantCal) {
          const ev = await moveEvent(env, current.cal, current.ev.id, wantCal);
          current = { cal: wantCal, ev: { ...current.ev, ...ev } };
          s.jobs.moved++;
          changed = true;
        }
        if (!sameJobEvent(current.ev, body)) {
          await patchEvent(env, wantCal, current.ev.id, body);
          s.jobs.updated++;
          changed = true;
        }
      }
      for (const x of extras) {
        await deleteEvent(env, x.cal, x.ev.id);
        s.jobs.duplicatesRemoved++;
        changed = true;
      }
      if (rec.calendar_event_id !== current.ev.id) {
        queueWrite("Jobs", jobsEventCol, rowNum, current.ev.id);
        changed = true;
      }
      if (!changed) s.jobs.unchanged++;
    });
  }

  // Rows deleted from the Sheet: remove the app-created events (they carry the jobId).
  for (const [id, found] of jobEvents) {
    if (seenJobs.has(id)) continue;
    await safe(async () => {
      for (const f of found) await deleteEvent(env, f.cal, f.ev.id);
      s.jobs.deleted += found.length;
    });
  }

  /* ---------------- Leave ---------------- */
  if (leaveTab) {
    const seenLeave = new Set<string>();
    for (const { rowNum, rec } of leaveTab.rows) {
      const id = rec.leave_id.trim();
      if (seenLeave.has(id)) continue;
      seenLeave.add(id);
      const from = normDate(rec.from_date);
      const to = normDate(rec.to_date) || from;
      if (to && to < cutoff) continue;
      s.leave.checked++;
      const tech = techById.get((rec.technician_id ?? "").trim());
      const found = leaveEvents.get(id) ?? [];
      const active = !/cancel/i.test(rec.status ?? "") && Boolean(from && tech?.calendarId);
      if (!active) {
        if (!found.length) {
          if (rec.calendar_event_id) queueWrite("Leave", leaveEventCol, rowNum, "");
          s.leave.unchanged++;
          continue;
        }
        await safe(async () => {
          for (const f of found) await deleteEvent(env, f.cal, f.ev.id);
          s.leave.deleted += found.length;
          if (rec.calendar_event_id) queueWrite("Leave", leaveEventCol, rowNum, "");
        });
        continue;
      }
      const type = /mc/i.test(rec.type) ? "MC" : /off/i.test(rec.type) ? "off" : "annual";
      const body = leaveEventBody({ id, fromDate: from, toDate: to, type, notes: rec.notes || undefined }, tech!.name);
      const wantCal = tech!.calendarId;
      const keep = found.find((f) => f.cal === wantCal) ?? found[0];
      const extras = found.filter((f) => f !== keep);
      await safe(async () => {
        let current = keep;
        let changed = false;
        if (!current) {
          const ev = await insertEvent(env, wantCal, body);
          current = { cal: wantCal, ev };
          s.leave.created++;
          changed = true;
        } else {
          if (current.cal !== wantCal) {
            const ev = await moveEvent(env, current.cal, current.ev.id, wantCal);
            current = { cal: wantCal, ev: { ...current.ev, ...ev } };
            s.leave.moved++;
            changed = true;
          }
          const e = current.ev;
          if (e.summary !== body.summary || (e.description ?? "") !== body.description || e.start?.date !== body.start.date || e.end?.date !== body.end.date) {
            await patchEvent(env, wantCal, e.id, body);
            s.leave.updated++;
            changed = true;
          }
        }
        for (const x of extras) {
          await deleteEvent(env, x.cal, x.ev.id);
          s.leave.duplicatesRemoved++;
          changed = true;
        }
        if (rec.calendar_event_id !== current.ev.id) {
          queueWrite("Leave", leaveEventCol, rowNum, current.ev.id);
          changed = true;
        }
        if (!changed) s.leave.unchanged++;
      });
    }
    for (const [id, found] of leaveEvents) {
      if (seenLeave.has(id)) continue;
      await safe(async () => {
        for (const f of found) await deleteEvent(env, f.cal, f.ev.id);
        s.leave.deleted += found.length;
      });
    }
  }

  // Write calendar_event_id values back in one batch.
  if (writes.length) {
    await gfetch(env, `${SHEETS}/${env.GOOGLE_SHEET_ID}/values:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ valueInputOption: "RAW", data: writes }),
    });
    s.sheetCellsWritten = writes.length;
  }
  s.ms = Date.now() - t0;
  return s;
}

function sameJobEvent(ev: ListedEvent, body: ReturnType<typeof eventBody>) {
  const st = localParts(ev.start);
  const en = localParts(ev.end);
  const bSt = localParts(body.start);
  const bEn = localParts(body.end);
  return (
    ev.summary === body.summary &&
    (ev.description ?? "") === body.description &&
    (ev.location ?? "") === (body.location ?? "") &&
    st.date === bSt.date &&
    st.time === bSt.time &&
    en.date === bEn.date &&
    en.time === bEn.time
  );
}
