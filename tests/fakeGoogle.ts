/**
 * In-memory stand-in for the Google Sheets and Calendar REST APIs, plugged in through globalThis.fetch.
 * Only the calls the Worker makes are implemented. Every request is logged so tests can assert on it.
 */

type Cell = string;
export interface FakeEvent {
  id: string;
  summary?: string;
  description?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
  extendedProperties?: { private?: Record<string, string> };
  [k: string]: unknown;
}

export interface Call {
  method: string;
  url: string;
  body?: unknown;
}

function colIndex(letters: string) {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Parses 'Tab'!A2:H or Tab!A:A into { tab, r1, c1, r2, c2 } (0-based, r2/c2 undefined = open). */
function parseRange(range: string) {
  const m = range.match(/^(?:'([^']+)'|([^!]+))!(?:([A-Z]+)(\d+)?)?(?::([A-Z]+)(\d+)?)?$/);
  if (!m) throw new Error(`Fake Sheets: cannot parse range ${range}`);
  const tab = m[1] ?? m[2];
  return {
    tab,
    c1: m[3] ? colIndex(m[3]) : 0,
    r1: m[4] ? Number(m[4]) - 1 : 0,
    c2: m[5] ? colIndex(m[5]) : m[3] && !range.includes(":") ? colIndex(m[3]) : undefined,
    r2: m[6] ? Number(m[6]) - 1 : undefined,
  };
}

export class FakeGoogle {
  tabs = new Map<string, Cell[][]>();
  calendars = new Map<string, FakeEvent[]>();
  calls: Call[] = [];
  private nextEvent = 1;
  private nextSheetId = 100;
  originalFetch = globalThis.fetch;

  install() {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => this.handle(input, init)) as typeof fetch;
  }
  uninstall() {
    globalThis.fetch = this.originalFetch;
  }

  setTab(name: string, rows: Cell[][]) {
    this.tabs.set(name, rows.map((r) => [...r]));
  }
  rows(name: string) {
    return this.tabs.get(name) ?? [];
  }
  /** Data rows of a tab as objects keyed by header. */
  records(name: string) {
    const [header = [], ...rest] = this.rows(name);
    return rest.filter((r) => r[0]).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
  }
  events(cal: string) {
    return this.calendars.get(cal) ?? [];
  }
  addEvent(cal: string, ev: Omit<FakeEvent, "id"> & { id?: string }) {
    const e = { ...ev, id: ev.id ?? `ev${this.nextEvent++}` } as FakeEvent;
    this.calendars.set(cal, [...this.events(cal), e]);
    return e;
  }

  private json(data: unknown, status = 200) {
    return new Response(status === 204 ? null : JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  }

  private readRange(range: string): Cell[][] {
    const { tab, r1, c1, r2, c2 } = parseRange(range);
    const rows = this.rows(tab);
    const out: Cell[][] = [];
    for (let r = r1; r <= (r2 ?? rows.length - 1); r++) {
      const row = rows[r] ?? [];
      const slice: Cell[] = [];
      for (let c = c1; c <= (c2 ?? row.length - 1); c++) slice.push(row[c] ?? "");
      while (slice.length && slice[slice.length - 1] === "") slice.pop();
      out.push(slice);
    }
    while (out.length && out[out.length - 1].length === 0) out.pop();
    return out;
  }

  private writeRange(range: string, values: Cell[][], formulas: boolean) {
    const { tab, r1, c1 } = parseRange(range);
    const rows = this.tabs.get(tab) ?? [];
    values.forEach((vals, i) => {
      const r = r1 + i;
      while (rows.length <= r) rows.push([]);
      vals.forEach((v, j) => {
        const c = c1 + j;
        while (rows[r].length <= c) rows[r].push("");
        // RAW keeps text as typed; USER_ENTERED would turn dates into numbers. Both store the text here.
        void formulas;
        rows[r][c] = String(v ?? "");
      });
    });
    this.tabs.set(tab, rows);
  }

  private async handle(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const req = input instanceof Request ? input : undefined;
    const url = new URL(req ? req.url : String(input));
    const method = (init?.method ?? req?.method ?? "GET").toUpperCase();
    const rawBody = init?.body ?? (req ? await req.clone().text() : undefined);
    let body: unknown = undefined;
    if (typeof rawBody === "string" && rawBody.startsWith("{")) body = JSON.parse(rawBody);

    if (url.hostname === "oauth2.googleapis.com") {
      this.calls.push({ method, url: url.href });
      return this.json({ access_token: "fake-token", expires_in: 3600 });
    }
    this.calls.push({ method, url: url.href, body });

    if (url.hostname === "sheets.googleapis.com") return this.sheets(url, method, body);
    if (url.hostname === "www.googleapis.com" && url.pathname.startsWith("/calendar/v3")) return this.calendar(url, method, body);
    throw new Error(`Fake Google: unexpected request ${method} ${url.href}`);
  }

  private sheets(url: URL, method: string, body: unknown): Response {
    const path = decodeURIComponent(url.pathname.replace(/^\/v4\/spreadsheets\/[^/:]+/, ""));
    if (path === "" && method === "GET") {
      return this.json({ sheets: [...this.tabs.keys()].map((title, i) => ({ properties: { sheetId: this.nextSheetId + i, title } })) });
    }
    if (path === ":batchUpdate" && method === "POST") {
      for (const r of (body as { requests: { addSheet?: { properties: { title: string } } }[] }).requests) {
        if (r.addSheet && !this.tabs.has(r.addSheet.properties.title)) this.tabs.set(r.addSheet.properties.title, []);
      }
      return this.json({ replies: [{}] });
    }
    if (path === "/values:batchUpdate" && method === "POST") {
      const data = (body as { data?: { range: string; values: Cell[][] }[] }).data ?? [];
      for (const d of data) this.writeRange(d.range, d.values, false);
      return this.json({ totalUpdatedCells: data.length });
    }
    if (path === "/values:batchGet" && method === "GET") {
      const ranges = url.searchParams.getAll("ranges");
      return this.json({ valueRanges: ranges.map((r) => ({ range: r, values: this.readRange(r) })) });
    }
    const m = path.match(/^\/values\/(.+?)(:append)?$/);
    if (m) {
      const range = m[1];
      const values = (body as { values?: Cell[][] } | undefined)?.values ?? [];
      if (m[2]) {
        const { tab } = parseRange(range);
        const rows = this.tabs.get(tab) ?? [];
        rows.push(...values.map((v) => v.map(String)));
        this.tabs.set(tab, rows);
        return this.json({ updates: { updatedRows: values.length } });
      }
      if (method === "PUT") {
        this.writeRange(range, values, url.searchParams.get("valueInputOption") === "USER_ENTERED");
        return this.json({ updatedCells: values.flat().length });
      }
      if (method === "GET") return this.json({ values: this.readRange(range) });
    }
    throw new Error(`Fake Sheets: unhandled ${method} ${path}`);
  }

  private calendar(url: URL, method: string, body: unknown): Response {
    const path = decodeURIComponent(url.pathname.replace(/^\/calendar\/v3/, ""));
    if (path === "/freeBusy" && method === "POST") {
      const b = body as { timeMin: string; timeMax: string; items: { id: string }[] };
      const calendars: Record<string, { busy: { start: string; end: string }[] }> = {};
      for (const it of b.items) {
        calendars[it.id] = {
          busy: this.events(it.id)
            .filter((e) => e.start?.dateTime)
            .map((e) => ({ start: e.start!.dateTime!, end: e.end!.dateTime! })),
        };
      }
      return this.json({ calendars });
    }
    const m = path.match(/^\/calendars\/([^/]+)\/events(?:\/([^/:]+?))?(?:([:/])move)?$/);
    if (!m) throw new Error(`Fake Calendar: unhandled ${method} ${path}`);
    const cal = decodeURIComponent(m[1]);
    const eventId = m[2] ? decodeURIComponent(m[2]) : undefined;

    if (m[3] && eventId && method === "POST") {
      const dest = url.searchParams.get("destination")!;
      const ev = this.events(cal).find((e) => e.id === eventId);
      if (!ev) return this.json({ error: "not found" }, 404);
      this.calendars.set(cal, this.events(cal).filter((e) => e.id !== eventId));
      this.calendars.set(dest, [...this.events(dest), ev]);
      return this.json(ev);
    }
    if (!eventId && method === "GET") {
      let items = this.events(cal);
      const pep = url.searchParams.get("privateExtendedProperty");
      if (pep) {
        const [k, v] = pep.split("=");
        items = items.filter((e) => e.extendedProperties?.private?.[k] === v);
      }
      const timeMin = url.searchParams.get("timeMin");
      const timeMax = url.searchParams.get("timeMax");
      if (timeMin || timeMax) {
        const day = (e: FakeEvent, which: "start" | "end") => e[which]?.date ?? e[which]?.dateTime?.slice(0, 10) ?? "";
        items = items.filter((e) => (!timeMax || day(e, "start") <= timeMax.slice(0, 10)) && (!timeMin || (e.end?.date ? e.end.date > timeMin.slice(0, 10) : day(e, "end") >= timeMin.slice(0, 10))));
      }
      // Like Google, return times with a UTC offset.
      const withOffset = (t?: { dateTime?: string; date?: string; timeZone?: string }) =>
        t?.dateTime && !/(Z|[+-]\d{2}:\d{2})$/.test(t.dateTime) ? { ...t, dateTime: t.dateTime + "+08:00" } : t;
      return this.json({ items: items.map((e) => ({ ...e, start: withOffset(e.start), end: withOffset(e.end) })) });
    }
    if (!eventId && method === "POST") {
      return this.json(this.addEvent(cal, body as FakeEvent));
    }
    const idx = this.events(cal).findIndex((e) => e.id === eventId);
    if (idx < 0) return this.json({ error: { message: "Not Found" } }, 404);
    if (method === "PATCH" || method === "PUT") {
      const merged = { ...this.events(cal)[idx], ...(body as FakeEvent) };
      this.calendars.get(cal)![idx] = merged;
      return this.json(merged);
    }
    if (method === "DELETE") {
      this.calendars.get(cal)!.splice(idx, 1);
      return this.json(undefined, 204);
    }
    throw new Error(`Fake Calendar: unhandled ${method} ${path}`);
  }
}
