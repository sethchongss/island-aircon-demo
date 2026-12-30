import { CalendarDays, ChevronLeft, ChevronRight, Inbox, LayoutDashboard, Menu, Plus, Receipt, RefreshCw, RotateCcw, Smartphone, Table2, Users, X } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useStore } from "../data/store";
import { addDays, fmtDay } from "../lib/dates";
import { useDrawers } from "../lib/nav";
import { ClientEditor } from "./ClientEditor";
import { useAddClient, useAddJob } from "./Forms";
import { JobEditor, JobTitle } from "./JobEditor";
import { Button, Drawer } from "./ui";

const NAV = [
  { to: "/", label: "Today", icon: LayoutDashboard, end: true },
  { to: "/schedule", label: "Schedule", icon: CalendarDays },
  { to: "/jobs", label: "Job tracker", icon: Table2 },
  { to: "/clients", label: "Clients", icon: Users },
  { to: "/invoices", label: "Invoices", icon: Receipt },
  { to: "/approvals", label: "Approvals", icon: Inbox, badge: true },
  { to: "/my-jobs", label: "My jobs today", icon: Smartphone },
];

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#0E8C9A" />
        <path d="M8 13h16M8 19h16M11 23l-1 3M16 23v3M21 23l1 3" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <div className="leading-tight">
        <div className="text-sm font-semibold">Island Aircon</div>
        <div className="text-[11px] text-stone-500">Jobs and team</div>
      </div>
    </div>
  );
}

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  const { local } = useStore();
  const waiting = local.approvals.filter((a) => a.status === "waiting").length;
  return (
    <nav aria-label="Main" className="space-y-0.5">
      {NAV.map(({ to, label, icon: Icon, end, badge }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
              isActive ? "bg-accent-soft text-accent-strong" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
            }`
          }
        >
          <Icon className="size-4 shrink-0" aria-hidden />
          <span className="flex-1">{label}</span>
          {badge && waiting > 0 && (
            <span className="num rounded-full bg-accent px-1.5 py-px text-[11px] font-semibold text-white" aria-label={`${waiting} waiting`}>
              {waiting}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function ModeBox() {
  const s = useStore();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="rounded-lg border border-line bg-white p-3 text-xs text-stone-600">
      {s.mode === "demo" ? (
        <>
          <div className="flex items-center gap-1.5 font-medium text-stone-800">
            <span className="size-1.5 rounded-full bg-amber-500" aria-hidden /> Demo data
          </div>
          <p className="mt-1">Sample jobs for a made-up firm. Your changes stay in this browser.</p>
          {confirm ? (
            <div className="mt-2 flex gap-1.5">
              <Button size="sm" variant="danger" onClick={() => (s.resetDemo(), setConfirm(false))}>
                Yes, reset
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button size="sm" className="mt-2 w-full" onClick={() => setConfirm(true)}>
              <RotateCcw className="size-3.5" aria-hidden /> Reset demo data
            </Button>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center gap-1.5 font-medium text-stone-800">
            <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden /> Live: Google Sheets and Calendar
          </div>
          <p className="mt-1">The Sheet is the master record. Calendars follow it within about 5 minutes.</p>
          <p className="mt-1 num" aria-live="polite">
            Last synced: {s.lastSynced ? s.lastSynced.toLocaleTimeString("en-SG", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" }) : "not yet"}
          </p>
          <Button size="sm" className="mt-2 w-full" onClick={() => void s.syncNow()} disabled={s.syncing}>
            <RefreshCw className={"size-3.5 " + (s.syncing ? "animate-spin" : "")} aria-hidden /> {s.syncing ? "Syncing…" : "Sync now"}
          </Button>
        </>
      )}
    </div>
  );
}

function DateControl() {
  const s = useStore();
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label="Previous day" onClick={() => s.setToday(addDays(s.today, -1))} className="rounded-md p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900">
        <ChevronLeft className="size-4" />
      </button>
      <label className="relative">
        <span className="sr-only">Date</span>
        <span className="num pointer-events-none flex h-8 items-center rounded-md border border-line bg-white px-2.5 text-sm font-medium whitespace-nowrap shadow-xs">
          {fmtDay(s.today)}
        </span>
        <input
          type="date"
          value={s.today}
          onChange={(e) => e.target.value && s.setToday(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label="Choose the day"
        />
      </label>
      <button type="button" aria-label="Next day" onClick={() => s.setToday(addDays(s.today, 1))} className="rounded-md p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900">
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}

function RecordDrawers() {
  const s = useStore();
  const d = useDrawers();
  const job = s.job(d.jobId);
  const client = s.client(d.clientId);
  return (
    <>
      <Drawer open={!!job} onClose={d.close} title={job ? <JobTitle job={job} /> : null}>
        {job && <JobEditor job={job} compact />}
      </Drawer>
      <Drawer
        open={!!client}
        onClose={d.close}
        title={
          client ? (
            <div>
              <div className="num text-xs font-medium text-stone-500">{client.id}</div>
              <div className="text-base font-semibold">{client.name}</div>
            </div>
          ) : null
        }
      >
        {client && <ClientEditor client={client} compact />}
      </Drawer>
    </>
  );
}

function Toasts() {
  const { toasts, dismissToast } = useStore();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:right-4 sm:left-auto sm:items-end">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto flex max-w-sm items-start gap-3 rounded-lg bg-stone-900 px-3.5 py-2.5 text-sm text-white shadow-lg">
          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-teal-300" aria-hidden />
          <span className="flex-1">{t.text}</span>
          <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss" className="text-stone-400 hover:text-white">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Layout() {
  const s = useStore();
  const [menu, setMenu] = useState(false);
  const addClient = useAddClient();
  const addJob = useAddJob();
  const loc = useLocation();
  const wide = loc.pathname.startsWith("/schedule") || loc.pathname.startsWith("/jobs");

  if (!s.ready)
    return <div className="grid min-h-dvh place-items-center text-sm text-stone-500">Loading…</div>;

  return (
    <div className="min-h-dvh md:pl-60">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-white px-3 py-4 md:flex">
        <div className="px-1.5 pb-5">
          <Brand />
        </div>
        <NavItems />
        <div className="mt-auto">
          <ModeBox />
        </div>
      </aside>

      {menu && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-stone-900/25" onClick={() => setMenu(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col bg-white px-3 py-4 shadow-2xl">
            <div className="flex items-center justify-between px-1.5 pb-5">
              <Brand />
              <button type="button" aria-label="Close menu" onClick={() => setMenu(false)} className="rounded-md p-1.5 hover:bg-stone-100">
                <X className="size-4" />
              </button>
            </div>
            <NavItems onNavigate={() => setMenu(false)} />
            <div className="mt-auto">
              <ModeBox />
            </div>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur">
        <div className="flex h-14 items-center gap-2 px-3 sm:px-5">
          <button type="button" aria-label="Open menu" onClick={() => setMenu(true)} className="rounded-md p-2 text-stone-600 hover:bg-stone-100 md:hidden">
            <Menu className="size-5" />
          </button>
          <div className="hidden sm:block md:hidden">
            <Brand />
          </div>
          <div className="flex-1" />
          <DateControl />
          <button type="button" aria-label="Add job" onClick={() => addJob()} className="ml-1 grid size-9 place-items-center rounded-md bg-accent text-white sm:hidden">
            <Plus className="size-4" />
          </button>
          <div className="ml-1 hidden items-center gap-2 sm:flex">
            <Button size="sm" onClick={() => addClient()}>
              <Plus className="size-3.5" aria-hidden /> Client
            </Button>
            <Button size="sm" variant="primary" onClick={() => addJob()}>
              <Plus className="size-3.5" aria-hidden /> Job
            </Button>
          </div>
        </div>
      </header>

      <main id="main" className={`mx-auto px-3 py-5 sm:px-5 sm:py-6 ${wide ? "max-w-[1600px]" : "max-w-6xl"}`}>
        {s.error && (
          <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            Could not load data: {s.error}
          </div>
        )}
        <Outlet />
      </main>
      <RecordDrawers />
      <Toasts />
    </div>
  );
}
