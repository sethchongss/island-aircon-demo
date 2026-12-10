import { isOnLeave } from "../lib/leave";
import { Check } from "lucide-react";
import { useStore } from "../data/store";
import { endTime, fromMins, toMins } from "../lib/dates";
import { freeWindows } from "../lib/availability";

type Option = { id: string; name: string; colour: string; state: "free" | "busy" | "leave" | "unknown"; detail: string };

/**
 * "Choose who goes": one row per technician saying in plain words whether they are free
 * at the chosen time, busy, or on leave. Leave blank to assign later.
 */
export function TechnicianPicker({
  date,
  start,
  durationMins,
  value,
  onChange,
  excludeJobId,
  allowNone = true,
}: {
  date?: string;
  start?: string;
  durationMins: number;
  value?: string;
  onChange: (techId: string | undefined) => void;
  excludeJobId?: string;
  allowNone?: boolean;
}) {
  const s = useStore();
  const options: Option[] = s.snap.technicians.map((t) => {
    if (!date) return { id: t.id, name: t.name, colour: t.colour, state: "unknown", detail: "Pick a date to see if they are free" };
    if (isOnLeave(s.snap, t.id, date)) return { id: t.id, name: t.name, colour: t.colour, state: "leave", detail: "On leave" };
    const jobs = s.snap.jobs
      .filter((j) => j.techId === t.id && j.date === date && j.start && j.id !== excludeJobId)
      .sort((a, b) => a.start!.localeCompare(b.start!));
    const others = jobs.length - (excludeJobId && s.snap.jobs.some((j) => j.id === excludeJobId && j.techId === t.id && j.date === date) ? 1 : 0);
  const count = `${jobs.length} ${jobs.length === 1 ? "job" : "jobs"} that day`;
  const otherCount = others === 0 ? "no other jobs that day" : `${others} other ${others === 1 ? "job" : "jobs"} that day`;
  const isCurrent = !!excludeJobId && jobs.length !== others;
    if (start) {
      const a = toMins(start);
      const b = a + durationMins;
      const clash = jobs.find((j) => toMins(j.start!) < b && toMins(j.start!) + j.durationMins > a);
      if (clash) {
        const who = s.client(clash.clientId)?.name ?? "a job";
        return { id: t.id, name: t.name, colour: t.colour, state: "busy", detail: `Busy ${clash.start} to ${endTime(clash.start!, clash.durationMins)} with ${who}` };
      }
      return { id: t.id, name: t.name, colour: t.colour, state: "free", detail: `${isCurrent ? "Doing this job" : `Free at ${start}`}, ${isCurrent ? otherCount : count}` };
    }
    const free = freeWindows({ techId: t.id, onLeave: false, busy: jobs.map((j) => ({ start: j.start!, end: endTime(j.start!, j.durationMins) })) });
    const gaps = free
      .filter((f) => f.end - f.start >= Math.max(durationMins, 60))
      .map((f) => `${fromMins(f.start)} to ${fromMins(f.end)}`);
    if (gaps.length === 0) return { id: t.id, name: t.name, colour: t.colour, state: "busy", detail: "No free hour left" };
    return { id: t.id, name: t.name, colour: t.colour, state: "free", detail: `Free ${gaps.join(", ")}${isCurrent ? " (doing this job)" : ""}` };
  });

  const dot = { free: "bg-emerald-500", busy: "bg-amber-500", leave: "bg-stone-400", unknown: "bg-stone-300" };

  return (
    <div role="radiogroup" aria-label="Choose who goes" className="grid gap-1.5">
      {options.map((o) => {
        const selected = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={o.state === "leave"}
            onClick={() => onChange(o.id)}
            className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              selected ? "border-accent bg-accent-soft/60 ring-1 ring-accent" : "border-line bg-white hover:border-stone-300"
            }`}
          >
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-stone-800 ring-1 ring-black/5" style={{ background: o.colour }}>
              {o.name.split(" ").map((w) => w[0]).join("").slice(0, 2)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{o.name}</span>
                <span className="mt-0.5 flex items-start gap-1.5">
                <span aria-hidden className={`mt-[5px] size-1.5 shrink-0 rounded-full ${dot[o.state]}`} />
                <span className="num text-xs leading-snug text-stone-600">{o.detail}</span>
              </span>
            </span>
            {selected && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
          </button>
        );
      })}
      {allowNone && (
        <button
          type="button"
          role="radio"
          aria-checked={!value}
          onClick={() => onChange(undefined)}
          className={`flex items-center gap-2.5 rounded-lg border border-dashed px-2.5 py-2 text-left text-sm ${!value ? "border-accent text-accent-strong" : "border-stone-300 text-stone-500 hover:border-stone-400"}`}
        >
          Assign later
        </button>
      )}
    </div>
  );
}
