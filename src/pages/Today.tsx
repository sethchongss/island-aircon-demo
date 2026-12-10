import { ArrowRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore, useAvailability } from "../data/store";
import type { DayAvailability, Job } from "../data/types";
import { busyBlocks, freeWindows, isFree, statusOf, STATUS_TEXT, type JobBlock, type TeamStatus } from "../lib/availability";
import { useAddJob } from "../components/Forms";
import { LeaveDialog } from "../components/LeaveDialog";
import { useState } from "react";
import { addDays, diffDays, endTime, fmtDate, fmtDay, fromMins, money } from "../lib/dates";
import { useDrawers } from "../lib/nav";
import { Button, Empty, PageHeader, Stat, StatusSelect } from "../components/ui";


type Segment =
  | { kind: "job"; start: number; end: number; job?: Job }
  | { kind: "free"; start: number; end: number };

/** Jobs and free gaps in time order. */
function segmentsFor(a: DayAvailability, blocks: JobBlock[]): Segment[] {
  if (a.onLeave) return [];
  const items: Segment[] = [...blocks.map((b) => ({ kind: "job" as const, ...b })), ...freeWindows(a).map((f) => ({ kind: "free" as const, ...f }))];
  return items.sort((x, y) => x.start - y.start);
}

const STATUS_UI: Record<TeamStatus, { pill: string; bar: string; card: string }> = {
  "free-all-day": { pill: "bg-emerald-600 text-white", bar: "bg-emerald-600", card: "border-emerald-200" },
  "free-morning": { pill: "bg-emerald-100 text-emerald-900 ring-1 ring-inset ring-emerald-300", bar: "bg-emerald-500", card: "border-emerald-200" },
  "mostly-free": { pill: "bg-emerald-600 text-white", bar: "bg-emerald-600", card: "border-emerald-200" },
  "free-afternoon": { pill: "bg-emerald-100 text-emerald-900 ring-1 ring-inset ring-emerald-300", bar: "bg-emerald-500", card: "border-emerald-200" },
  "has-free-time": { pill: "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200", bar: "bg-emerald-400", card: "border-line" },
  "fully-booked": { pill: "bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-300", bar: "bg-amber-400", card: "border-line" },
  "on-leave": { pill: "bg-stone-200 text-stone-600", bar: "bg-stone-300", card: "border-line bg-stone-50/60" },
};

function initials(name: string) {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function TechCard({ a }: { a: DayAvailability }) {
  const s = useStore();
  const { openJob } = useDrawers();
  const addJob = useAddJob();
  const [leaveFor, setLeaveFor] = useState<string | null>(null);
  const t = s.tech(a.techId)!;
  const blocks = busyBlocks(a, s.snap.jobs, s.today);
  const status = statusOf(a, blocks);
  const ui = STATUS_UI[status];
  const segs = segmentsFor(a, blocks);

  return (
    <>
    {leaveFor && <LeaveDialog techId={leaveFor} onClose={() => setLeaveFor(null)} />}
    <article aria-label={`${t.name}: ${STATUS_TEXT[status]}`} className={`card flex flex-col overflow-hidden ${ui.card}`}>
      <div className={`h-1.5 ${ui.bar}`} aria-hidden />
      <header className="flex items-center gap-3 px-4 pt-3.5">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold text-stone-800 ring-1 ring-black/5"
          style={{ background: t.colour }}
        >
          {initials(t.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-base font-semibold">{t.name}</div>
          <div className="num text-xs text-stone-500">
            {a.onLeave ? "Not working today" : blocks.length === 0 ? "No jobs today" : `${blocks.length} ${blocks.length === 1 ? "job" : "jobs"} today`}
          </div>
        </div>
      </header>
      <div className="px-4 pt-3">
        <div className={`inline-flex items-center rounded-lg px-3 py-1.5 text-lg font-semibold ${ui.pill}`}>{STATUS_TEXT[status]}</div>
      </div>

      {/* The day in time order: one row per job, one row per free gap. */}
      <ol className="flex-1 space-y-1.5 px-4 pt-3 pb-1">
        {a.onLeave && <li className="rounded-md bg-stone-100 px-3 py-3 text-center text-sm text-stone-500">On leave today. No jobs can be given to {t.name}.</li>}
        {segs.map((x, i) => {
          const range = (
            <span className="num w-[92px] shrink-0 text-xs">
              {fromMins(x.start)} to {fromMins(x.end)}
            </span>
          );
          if (x.kind === "free")
            return (
              <li key={`f${i}`}>
                <button
                  type="button"
                  onClick={() => addJob({ date: s.today, start: fromMins(Math.min(Math.ceil(x.start / 60) * 60, Math.max(x.start, x.end - 60))), techId: t.id })}
                  className="flex w-full items-center gap-2 rounded-md border border-dashed border-emerald-400 bg-emerald-50/70 px-2.5 py-2 text-left text-emerald-800 hover:bg-emerald-100"
                >
                  {range}
                  <span className="flex-1 text-sm font-semibold">Free</span>
                  <span className="inline-flex items-center gap-0.5 text-xs font-medium">
                    <Plus className="size-3" aria-hidden /> Book
                  </span>
                </button>
              </li>
            );
          const c = x.job ? s.client(x.job.clientId) : undefined;
          const inner = (
            <>
              {range}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{c?.name ?? "Busy"}</span>
                {x.job && <span className="block truncate text-xs opacity-75">{x.job.service}</span>}
              </span>
            </>
          );
          const cls = "flex w-full items-center gap-2 rounded-md border border-black/5 px-2.5 py-2 text-left text-stone-900 shadow-xs";
          return (
            <li key={`j${i}`}>
              {x.job ? (
                <button type="button" onClick={() => openJob(x.job!.id)} className={`${cls} hover:shadow-md`} style={{ background: t.colour }}>
                  {inner}
                </button>
              ) : (
                <div className={cls} style={{ background: t.colour }}>
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <footer className="mt-2 flex items-center justify-between gap-2 border-t border-line px-4 py-2.5">
        {isFree(status) ? (
          <Button size="sm" variant="primary" onClick={() => addJob({ date: s.today, techId: t.id })}>
            <Plus className="size-3.5" aria-hidden /> Book {t.name}
          </Button>
        ) : (
          <span className="text-xs text-stone-500">{a.onLeave ? "No jobs today" : "No free hour left today"}</span>
        )}
        <Button size="sm" variant="ghost" onClick={() => (a.onLeave ? s.removeLeave(t.id, s.today) : setLeaveFor(t.id))}>
          {a.onLeave ? "Mark as working" : "Mark on leave"}
        </Button>
      </footer>
    </article>
    </>
  );
}

function listNames(names: string[]) {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** One plain sentence: "3 technicians have free time today: Raju, Hafiz and Daniel. Wei Jie is on leave." */
function teamSummary(avail: DayAvailability[], jobs: Job[], date: string, nameOf: (id: string) => string) {
  const by = (pred: (st: TeamStatus) => boolean) =>
    avail.filter((a) => pred(statusOf(a, busyBlocks(a, jobs, date)))).map((a) => nameOf(a.techId));
  const free = by(isFree);
  const full = by((st) => st === "fully-booked");
  const leave = by((st) => st === "on-leave");
  const parts: string[] = [];
  parts.push(
    free.length
      ? `${free.length === 1 ? "1 technician has" : `${free.length} technicians have`} free time today: ${listNames(free)}.`
      : "No technician has a free hour today.",
  );
  if (full.length) parts.push(`${listNames(full)} ${full.length === 1 ? "is" : "are"} fully booked.`);
  if (leave.length) parts.push(`${listNames(leave)} ${leave.length === 1 ? "is" : "are"} on leave.`);
  return parts.join(" ");
}

export function TodayPage() {
  const s = useStore();
  const { openJob, openClient } = useDrawers();
  const avail = useAvailability(s.today);
  const todays = s.snap.jobs.filter((j) => j.date === s.today && j.start).sort((a, b) => a.start!.localeCompare(b.start!));
  const outstanding = s.snap.jobs.filter((j) => j.status === "Invoice sent");
  const renewals = s.snap.clients
    .filter((c) => c.contract && c.renewalDate && c.renewalDate >= s.today && c.renewalDate <= addDays(s.today, 60))
    .sort((a, b) => a.renewalDate!.localeCompare(b.renewalDate!));
  const waiting = s.local.approvals.filter((a) => a.status === "waiting").length;
  const freeCount = avail.filter((a) => !a.onLeave && freeWindows(a).length > 0).length;

  return (
    <>
      <PageHeader title="Today" sub={fmtDay(s.today)} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Jobs today" value={todays.length} hint={`${freeCount} of ${avail.length} technicians have free time`} />
        <Stat label="Invoices outstanding" value={outstanding.length} hint={`${money(outstanding.reduce((m, j) => m + j.price, 0))} to collect`} />
        <Stat label="Renewals due in 60 days" value={renewals.length} hint="Service contracts" />
        <Stat label="Waiting for your OK" value={waiting} hint={<Link className="text-accent hover:underline" to="/approvals">Open approvals</Link>} accent={waiting > 0} />
      </div>

      <section className="mt-7" aria-labelledby="team">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="team" className="text-base font-semibold">
              Who is free to deploy
            </h2>
            <p className="text-sm text-stone-600">{teamSummary(avail, s.snap.jobs, s.today, (id) => s.tech(id)?.name ?? "")}</p>
          </div>
          <span className="text-xs text-stone-500">{s.mode === "google" ? "From each technician's Google Calendar" : "From each technician's calendar"}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {avail.map((a) => (
            <TechCard key={a.techId} a={a} />
          ))}
        </div>
      </section>

      <div className="mt-7 grid gap-6 lg:grid-cols-[1fr_340px]">
        <section aria-labelledby="todays-jobs">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="todays-jobs" className="text-base font-semibold">
              Today's jobs
            </h2>
            <Link to="/schedule" className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
              Schedule <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
          {todays.length === 0 ? (
            <Empty>No jobs booked on this day.</Empty>
          ) : (
            <ul className="card divide-y divide-line overflow-hidden">
              {todays.map((j) => {
                const c = s.client(j.clientId);
                return (
                  <li key={j.id} className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50">
                    <div className="num w-[92px] shrink-0 text-sm font-medium">
                      {j.start}
                      <span className="block text-xs font-normal text-stone-500">to {endTime(j.start!, j.durationMins)}</span>
                    </div>
                    <button type="button" onClick={() => openJob(j.id)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-sm font-medium">
                        {c?.name} <span className="font-normal text-stone-500">· {j.service}</span>
                      </span>
                      <span className="block truncate text-xs text-stone-500">
                        {c?.address.split(", Singapore")[0]} · {s.tech(j.techId)?.name ?? "No technician"}
                      </span>
                    </button>
                    <StatusSelect value={j.status} onChange={(st) => s.updateJob(j.id, { status: st })} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section aria-labelledby="renewals">
            <h2 id="renewals" className="mb-3 text-base font-semibold">
              Contract renewals due
            </h2>
            {renewals.length === 0 ? (
              <Empty>None in the next 60 days.</Empty>
            ) : (
              <ul className="card divide-y divide-line">
                {renewals.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => openClient(c.id)} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-stone-50">
                      <span className="font-medium">{c.name}</span>
                      <span className="num text-stone-500">
                        {fmtDate(c.renewalDate)} · {diffDays(c.renewalDate!, s.today)} days
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="changes">
            <h2 id="changes" className="mb-3 text-base font-semibold">
              Recent changes
            </h2>
            {s.local.activity.length === 0 ? (
              <Empty>Changes you make show here, with what was updated.</Empty>
            ) : (
              <ul className="card divide-y divide-line text-sm">
                {s.local.activity.slice(0, 6).map((a) => (
                  <li key={a.id} className="px-4 py-2.5">
                    <div>{a.text}</div>
                    <div className="num text-xs text-stone-400">
                      {new Date(a.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" })}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
