import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore, useAvailability } from "../data/store";
import type { DayAvailability } from "../data/types";
import { addDays, diffDays, endTime, fmtDate, fmtDay, fromMins, money, toMins } from "../lib/dates";
import { useDrawers } from "../lib/nav";
import { Button, Empty, PageHeader, Stat, StatusSelect } from "../components/ui";

const DAY_START = 8 * 60;
const DAY_END = 19 * 60;

function freeWindows(a: DayAvailability) {
  const out: { start: number; end: number }[] = [];
  let cur = DAY_START;
  for (const b of [...a.busy].sort((x, y) => toMins(x.start) - toMins(y.start))) {
    const s = toMins(b.start);
    if (s - cur >= 60) out.push({ start: cur, end: s });
    cur = Math.max(cur, toMins(b.end));
  }
  if (DAY_END - cur >= 60) out.push({ start: cur, end: DAY_END });
  return out;
}

function TeamCard({ a }: { a: DayAvailability }) {
  const s = useStore();
  const t = s.tech(a.techId)!;
  const free = a.onLeave ? [] : freeWindows(a);
  const bookedMins = a.busy.reduce((m, b) => m + toMins(b.end) - toMins(b.start), 0);
  const state = a.onLeave ? "On leave" : free.length === 0 ? "Fully booked" : a.busy.length === 0 ? "Free all day" : "Free slots";
  const badge = a.onLeave
    ? "bg-stone-100 text-stone-600 ring-stone-200"
    : free.length === 0
      ? "bg-rose-50 text-rose-700 ring-rose-200"
      : "bg-emerald-50 text-emerald-700 ring-emerald-200";
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold">{t.name}</div>
          <div className="num text-xs text-stone-500">
            {a.onLeave ? "Not working today" : `${a.busy.length} ${a.busy.length === 1 ? "job" : "jobs"}, ${Math.round((bookedMins / 60) * 10) / 10} h booked`}
          </div>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${badge}`}>{state}</span>
      </div>
      <div className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-emerald-100" aria-hidden>
        {a.onLeave ? (
          <div className="absolute inset-0 bg-stone-200 [background-image:repeating-linear-gradient(45deg,transparent_0_4px,rgb(255_255_255/0.6)_4px_8px)]" />
        ) : (
          a.busy.map((b, i) => (
            <div
              key={i}
              className="absolute inset-y-0 bg-accent"
              style={{
                left: `${((toMins(b.start) - DAY_START) / (DAY_END - DAY_START)) * 100}%`,
                width: `${((toMins(b.end) - toMins(b.start)) / (DAY_END - DAY_START)) * 100}%`,
              }}
            />
          ))
        )}
      </div>
      <div className="num mt-1 flex justify-between text-[10px] text-stone-400" aria-hidden>
        <span>8:00</span>
        <span>13:30</span>
        <span>19:00</span>
      </div>
      <p className="num mt-2 min-h-10 text-sm text-stone-600">
        {a.onLeave
          ? "On leave. Jobs cannot be given to him today."
          : free.length
            ? `Free ${free.map((f) => `${fromMins(f.start)} to ${fromMins(f.end)}`).join(", ")}`
            : "No free hour left today."}
      </p>
      <Button size="sm" variant="ghost" className="mt-1 -ml-2" onClick={() => s.setLeave(t.id, s.today, !a.onLeave)}>
        {a.onLeave ? "Mark as working" : "Mark on leave"}
      </Button>
    </div>
  );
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
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 id="team" className="text-base font-semibold">
            Who is free to deploy
          </h2>
          <span className="text-xs text-stone-500">{s.mode === "google" ? "From each technician's Google Calendar" : "From each technician's calendar"}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {avail.map((a) => (
            <TeamCard key={a.techId} a={a} />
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
