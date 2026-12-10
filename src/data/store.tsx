import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { addMonths, fmtDate, fmtDayShort, nowISO, realTodaySG, endTime } from "../lib/dates";
import { availabilityFromJobs, type DataAdapter } from "./adapter";
import { DemoAdapter } from "./demoAdapter";
import { GoogleAdapter, detectMode } from "./googleAdapter";
import { DEMO_TODAY, seedApprovals } from "./seed";
import type { Activity, Approval, Client, DayAvailability, Job, Leave, LeaveType, Snapshot, Technician } from "./types";
import { leaveOnDay, nextLeaveId } from "../lib/leave";

/** Things kept in the browser in both modes: drafts, recent changes, photos, chosen date. */
interface LocalState {
  approvals: Approval[];
  activity: Activity[];
  photos: Record<string, string[]>;
  today: string;
}
const LOCAL_KEY = "island-aircon-demo:local:v1";

function seedLocal(mode: "demo" | "google"): LocalState {
  return {
    approvals: mode === "demo" ? structuredClone(seedApprovals) : [],
    activity: [],
    photos: {},
    today: mode === "demo" ? DEMO_TODAY : realTodaySG(),
  };
}

export interface Toast {
  id: number;
  text: string;
}

interface StoreValue {
  ready: boolean;
  error?: string;
  mode: "demo" | "google";
  snap: Snapshot;
  local: LocalState;
  today: string;
  setToday(d: string): void;
  client(id?: string): Client | undefined;
  tech(id?: string): Technician | undefined;
  job(id?: string): Job | undefined;
  addClient(input: Omit<Client, "id" | "createdAt">): Client;
  updateClient(id: string, patch: Partial<Client>): void;
  addJob(input: Omit<Job, "id">): Job;
  updateJob(id: string, patch: Partial<Job>, note?: string): void;
  /** Adds leave (one day or a range) as a Leave row, with a matching all-day calendar event in Google mode. */
  addLeave(techId: string, fromDate: string, toDate: string, type: LeaveType, notes?: string): void;
  /** "Mark as working": cancels the technician's leave covering that day. */
  removeLeave(techId: string, date: string): void;
  approve(id: string): void;
  editApproval(id: string, body: string): void;
  draftInvoice(jobId: string): void;
  draftReport(jobId: string): void;
  addPhoto(jobId: string, dataUrl: string): void;
  removePhoto(jobId: string, index: number): void;
  resetDemo(): Promise<void>;
  toasts: Toast[];
  toast(text: string): void;
  dismissToast(id: number): void;
}

const Ctx = createContext<StoreValue | null>(null);

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore outside StoreProvider");
  return v;
}

const EMPTY: Snapshot = { clients: [], jobs: [], technicians: [], leaves: [] };

function nextId(prefix: string, ids: string[], start: number, pad = 3) {
  const max = ids.reduce((m, id) => {
    const n = Number(id.replace(/\D/g, ""));
    return Number.isFinite(n) && n > m ? n : m;
  }, start);
  return `${prefix}${String(max + 1).padStart(pad, "0")}`;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const adapterRef = useRef<DataAdapter>(new DemoAdapter());
  const [mode, setMode] = useState<"demo" | "google">("demo");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string>();
  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const [local, setLocal] = useState<LocalState>(() => seedLocal("demo"));
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Start up: pick the adapter, load data and local state.
  useEffect(() => {
    let alive = true;
    (async () => {
      const m = await detectMode();
      const adapter = m === "google" ? new GoogleAdapter() : new DemoAdapter();
      adapterRef.current = adapter;
      try {
        const data = await adapter.load();
        let loc = seedLocal(m);
        try {
          const raw = localStorage.getItem(LOCAL_KEY);
          if (raw) loc = { ...loc, ...JSON.parse(raw) };
        } catch {
          /* ignore */
        }
        if (!alive) return;
        setMode(m);
        setSnap(data);
        setLocal(loc);
      } catch (e) {
        if (alive) setError(String(e));
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(local));
    } catch {
      /* photos may fill storage; ignore */
    }
  }, [local, ready]);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const log = useCallback((text: string) => {
    setLocal((l) => ({ ...l, activity: [{ id: crypto.randomUUID(), at: nowISO(), text }, ...l.activity].slice(0, 40) }));
  }, []);

  const run = useCallback(
    (p: Promise<unknown>) => {
      p.catch((e) => toast(`Could not save: ${String(e).slice(0, 120)}`));
    },
    [toast],
  );

  const commitSnap = (next: Snapshot) => {
    snapRef.current = next;
    setSnap(next);
  };

  const client = useCallback((id?: string) => snap.clients.find((c) => c.id === id), [snap]);
  const tech = useCallback((id?: string) => snap.technicians.find((t) => t.id === id), [snap]);
  const job = useCallback((id?: string) => snap.jobs.find((j) => j.id === id), [snap]);

  const addClient: StoreValue["addClient"] = (input) => {
    const s = snapRef.current;
    const c: Client = { ...input, id: nextId("C", s.clients.map((x) => x.id), 0), createdAt: local.today };
    commitSnap({ ...s, clients: [...s.clients, c] });
    run(adapterRef.current.addClient(c));
    log(`Added client ${c.name}. New row in the Clients sheet.`);
    toast(`${c.name} added. Clients sheet updated.`);
    return c;
  };

  const updateClient: StoreValue["updateClient"] = (id, patch) => {
    const s = snapRef.current;
    const prev = s.clients.find((c) => c.id === id);
    if (!prev) return;
    const c = { ...prev, ...patch };
    if (!c.contract) c.renewalDate = undefined;
    commitSnap({ ...s, clients: s.clients.map((x) => (x.id === id ? c : x)) });
    run(adapterRef.current.updateClient(c));
  };

  const addJob: StoreValue["addJob"] = (input) => {
    const s = snapRef.current;
    const j: Job = { ...input, id: nextId("IA-", s.jobs.map((x) => x.id), 1000, 4) };
    if (j.date && j.start && j.techId && j.status === "New") j.status = "Booked";
    commitSnap({ ...s, jobs: [...s.jobs, j] });
    run(adapterRef.current.addJob(j));
    const who = s.clients.find((c) => c.id === j.clientId)?.name ?? "client";
    const scheduled = j.date && j.start && j.techId;
    log(`Added job ${j.id} for ${who}.${scheduled ? " Jobs sheet and calendar updated." : " Jobs sheet updated."}`);
    toast(`Job ${j.id} added${scheduled ? ". Sheet and calendar updated." : ". Jobs sheet updated."}`);
    return j;
  };

  const updateJob: StoreValue["updateJob"] = (id, patch, note) => {
    const s = snapRef.current;
    const prev = s.jobs.find((j) => j.id === id);
    if (!prev) return;
    const j: Job = { ...prev, ...patch };
    // Small rules that keep the record tidy.
    if (patch.status === "Done" && !j.nextVisit && j.date) j.nextVisit = addMonths(j.date, 6);
    if (patch.status === "Paid" && !j.paidAt) j.paidAt = local.today;
    if (patch.status === "Invoice sent" && !j.invoiceNo) {
      j.invoiceNo = nextId("INV-2612-", s.jobs.map((x) => x.invoiceNo ?? ""), 0);
      j.invoiceSentAt = local.today;
    }
    if (prev.status === "New" && j.date && j.start && j.techId && !patch.status) j.status = "Booked";
    commitSnap({ ...s, jobs: s.jobs.map((x) => (x.id === id ? j : x)) });
    run(adapterRef.current.updateJob(j, prev));
    const timeChanged =
      prev.date !== j.date || prev.start !== j.start || prev.techId !== j.techId || prev.durationMins !== j.durationMins;
    if (timeChanged && j.date && j.start) {
      const t = s.technicians.find((x) => x.id === j.techId)?.name ?? "no technician";
      const msg = `${j.id} now ${fmtDayShort(j.date)}, ${j.start} to ${endTime(j.start, j.durationMins)}, ${t}.`;
      log(`${msg} Calendar event and Jobs sheet updated.`);
      toast(note ?? `${msg} Calendar and sheet updated.`);
    } else if (patch.status && patch.status !== prev.status) {
      log(`${j.id} marked ${j.status}. Jobs sheet updated.`);
      toast(note ?? `${j.id} marked ${j.status}.`);
    } else if (note) {
      toast(note);
    }
  };

  const addLeave: StoreValue["addLeave"] = (techId, fromDate, toDate, type, notes) => {
    const s = snapRef.current;
    const t = s.technicians.find((x) => x.id === techId);
    if (!t) return;
    const [from, to] = fromDate <= toDate ? [fromDate, toDate] : [toDate, fromDate];
    const l: Leave = { id: nextLeaveId(s.leaves ?? []), techId, fromDate: from, toDate: to, type, notes: notes || undefined, status: "active" };
    commitSnap({ ...s, leaves: [...(s.leaves ?? []), l] });
    run(adapterRef.current.addLeave(l));
    const span = from === to ? fmtDayShort(from) : `${fmtDayShort(from)} to ${fmtDayShort(to)}`;
    log(`${t.name} on ${type === "MC" ? "MC" : "leave"} ${span}. Leave tab and calendar updated.`);
    toast(`${t.name} marked on ${type === "MC" ? "MC" : "leave"} for ${span}. Leave tab and calendar updated.`);
  };

  /** Makes a technician available again on one day: cancels matching Leave rows and removes old leave_dates entries. */
  const removeLeave: StoreValue["removeLeave"] = (techId, date) => {
    const s = snapRef.current;
    const t = s.technicians.find((x) => x.id === techId);
    if (!t) return;
    const matching = leaveOnDay(s, techId, date);
    const leaves = (s.leaves ?? []).map((l) => (matching.some((m) => m.id === l.id) ? { ...l, status: "cancelled" as const } : l));
    const calendarLeave = (s.calendarLeave ?? []).filter((c) => !(c.techId === techId && c.date === date));
    let technicians = s.technicians;
    if (t.leave.includes(date)) {
      const nt = { ...t, leave: t.leave.filter((d) => d !== date) };
      technicians = technicians.map((x) => (x.id === techId ? nt : x));
      run(adapterRef.current.updateTechnician(nt));
    }
    commitSnap({ ...s, leaves, calendarLeave, technicians });
    run(adapterRef.current.removeLeaveDay(techId, date));
    const multi = matching.find((m) => m.fromDate !== m.toDate);
    log(`${t.name} back at work ${fmtDayShort(date)}. Leave tab and calendar updated.`);
    toast(
      multi
        ? `${t.name} marked available for ${fmtDayShort(date)}. The whole leave ${fmtDayShort(multi.fromDate)} to ${fmtDayShort(multi.toDate)} was cancelled.`
        : `${t.name} marked available for ${fmtDayShort(date)}. Leave tab and calendar updated.`,
    );
  };

  const approve: StoreValue["approve"] = (id) => {
    const a = local.approvals.find((x) => x.id === id);
    if (!a) return;
    setLocal((l) => ({
      ...l,
      approvals: l.approvals.map((x) => (x.id === id ? { ...x, status: "approved", approvedAt: nowISO() } : x)),
    }));
    if (a.kind === "invoice" && a.jobId) {
      const j = snapRef.current.jobs.find((x) => x.id === a.jobId);
      if (j && j.status !== "Paid") updateJob(a.jobId, { status: "Invoice sent" }, `Invoice approved and sent to ${a.to.split(",")[0]}.`);
    } else {
      log(`${a.title} for ${a.to.split(",")[0]} approved and sent.`);
      toast(`Approved. ${a.title} sent to ${a.to.split(",")[0]}.`);
    }
  };

  const editApproval: StoreValue["editApproval"] = (id, body) => {
    setLocal((l) => ({ ...l, approvals: l.approvals.map((x) => (x.id === id ? { ...x, body } : x)) }));
    toast("Draft saved.");
  };

  const draftInvoice: StoreValue["draftInvoice"] = (jobId) => {
    const j = snapRef.current.jobs.find((x) => x.id === jobId);
    const c = snapRef.current.clients.find((x) => x.id === j?.clientId);
    if (!j || !c) return;
    if (local.approvals.some((a) => a.jobId === jobId && a.kind === "invoice" && a.status === "waiting")) {
      toast("There is already an invoice draft waiting for your OK.");
      return;
    }
    const a: Approval = {
      id: crypto.randomUUID(),
      kind: "invoice",
      jobId,
      clientId: c.id,
      to: `${c.name}, WhatsApp`,
      title: "Invoice",
      body: `Invoice for aircon servicing, ${j.date ? fmtDayShort(j.date) : ""}\nCustomer: ${c.name}, ${c.address}\n\n${j.service} servicing: S$${j.price}\nTotal due: S$${j.price}\n\nPay by PayNow to UEN 2026XXXXXX (demo) within 14 days. Thank you!`,
      status: "waiting",
      createdAt: nowISO(),
    };
    setLocal((l) => ({ ...l, approvals: [a, ...l.approvals] }));
    toast(`Invoice draft for ${c.name} is in Approvals.`);
  };

  const draftReport: StoreValue["draftReport"] = (jobId) => {
    const j = snapRef.current.jobs.find((x) => x.id === jobId);
    const c = snapRef.current.clients.find((x) => x.id === j?.clientId);
    const t = snapRef.current.technicians.find((x) => x.id === j?.techId);
    if (!j || !c) return;
    const photos = local.photos[jobId]?.length ?? 0;
    const a: Approval = {
      id: crypto.randomUUID(),
      kind: "report",
      jobId,
      clientId: c.id,
      to: `${c.name}, WhatsApp`,
      title: "Service report",
      body: `Service report, ${j.date ? fmtDayShort(j.date) : ""}\nCustomer: ${c.name}, ${c.address}\nUnits: ${j.service}\nTechnician: ${t?.name ?? ""}\n\nWork done: filters washed, coils and blower cleaned, drain pipes flushed.\nTechnician's notes: ${j.notes?.trim() || "No issues found."}${photos ? `\nPhotos: ${photos} attached.` : ""}${j.date ? `\nNext service due: ${fmtDate(addMonths(j.date, 6))}.` : ""}`,
      status: "waiting",
      createdAt: nowISO(),
    };
    setLocal((l) => ({ ...l, approvals: [a, ...l.approvals] }));
  };

  const addPhoto: StoreValue["addPhoto"] = (jobId, dataUrl) => {
    setLocal((l) => ({ ...l, photos: { ...l.photos, [jobId]: [...(l.photos[jobId] ?? []), dataUrl] } }));
    toast("Photo saved to the job.");
  };
  const removePhoto: StoreValue["removePhoto"] = (jobId, index) => {
    setLocal((l) => ({ ...l, photos: { ...l.photos, [jobId]: (l.photos[jobId] ?? []).filter((_, i) => i !== index) } }));
  };

  const resetDemo = async () => {
    const a = adapterRef.current;
    if (a.reset) commitSnap(await a.reset());
    const loc = seedLocal(a.mode);
    setLocal(loc);
    toast("Demo data reset.");
  };

  const value: StoreValue = {
    ready,
    error,
    mode,
    snap,
    local,
    today: local.today,
    setToday: (d) => setLocal((l) => ({ ...l, today: d })),
    client,
    tech,
    job,
    addClient,
    updateClient,
    addJob,
    updateJob,
    addLeave,
    removeLeave,
    approve,
    editApproval,
    draftInvoice,
    draftReport,
    addPhoto,
    removePhoto,
    resetDemo,
    toasts,
    toast,
    dismissToast,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Free or busy per technician for a day. Google mode asks Calendar free/busy; demo works it out from jobs. */
export function useAvailability(date: string): DayAvailability[] {
  const { snap, mode } = useStore();
  const local = useMemo(() => availabilityFromJobs(date, snap), [date, snap]);
  const [remote, setRemote] = useState<DayAvailability[] | null>(null);
  useEffect(() => {
    if (mode !== "google") return;
    let alive = true;
    new GoogleAdapter()
      .availability(date)
      .then((r) => alive && setRemote(r))
      .catch(() => alive && setRemote(null));
    return () => {
      alive = false;
    };
  }, [date, mode, snap]);
  return mode === "google" && remote ? remote : local;
}
