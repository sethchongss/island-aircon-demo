import { isOnLeave } from "../lib/leave";
import { Camera, Check, MapPin, Phone, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button, Empty, StatusPill } from "../components/ui";
import { useStore } from "../data/store";
import type { Job } from "../data/types";
import { endTime, fmtDay } from "../lib/dates";

const TECH_KEY = "island-aircon-demo:me";

/** Shrinks a photo so it fits in browser storage. */
async function shrink(file: File, max = 1024): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function JobCard({ job, n }: { job: Job; n: number }) {
  const s = useStore();
  const c = s.client(job.clientId);
  const photos = s.local.photos[job.id] ?? [];
  const file = useRef<HTMLInputElement>(null);
  const [notes, setNotes] = useState(job.notes ?? "");
  const [busy, setBusy] = useState(false);
  const done = ["Done", "Invoice sent", "Paid"].includes(job.status);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) s.addPhoto(job.id, await shrink(f));
    } catch {
      s.toast("That photo could not be read. Try another one.");
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  };

  return (
    <li className="card overflow-hidden">
      <div className="flex items-start gap-3 px-4 pt-4">
        <div className="num grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong">{n}</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="num text-sm font-semibold">
              {job.start} to {endTime(job.start!, job.durationMins)}
            </div>
            <StatusPill status={job.status} />
          </div>
          <div className="mt-0.5 text-base font-semibold">{c?.name}</div>
          <div className="text-sm text-stone-600">{job.service}</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 px-4 min-[420px]:grid-cols-[1fr_auto]">
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c?.address ?? "")}`}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:bg-stone-50"
        >
          <MapPin className="size-4 shrink-0 text-accent" aria-hidden />
          <span>{c?.address.split(", Singapore")[0]}</span>
        </a>
        <a href={`tel:${c?.phone.replace(/\s/g, "")}`} className="num flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:bg-stone-50">
          <Phone className="size-4 shrink-0 text-accent" aria-hidden /> {c?.phone}
        </a>
      </div>
      <div className="px-4 pt-3">
        <label className="label" htmlFor={`notes-${job.id}`}>
          Notes
        </label>
        <textarea
          id={`notes-${job.id}`}
          className="input min-h-20"
          value={notes}
          placeholder="What you found, parts used, anything for next time"
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => notes !== (job.notes ?? "") && s.updateJob(job.id, { notes }, "Notes saved.")}
        />
      </div>
      <div className="px-4 pt-3">
        <div className="label">Photos</div>
        <div className="flex flex-wrap gap-2">
          {photos.map((p, i) => (
            <div key={i} className="relative">
              <img src={p} alt={`Photo ${i + 1} for ${c?.name}`} className="size-20 rounded-lg object-cover" />
              <button
                type="button"
                aria-label={`Remove photo ${i + 1}`}
                onClick={() => s.removePhoto(job.id, i)}
                className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-white text-stone-600 shadow ring-1 ring-line"
              >
                <Trash2 className="size-3" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => file.current?.click()}
            disabled={busy}
            className="grid size-20 place-items-center rounded-lg border border-dashed border-stone-300 text-xs text-stone-500 hover:border-accent hover:text-accent"
          >
            <span className="flex flex-col items-center gap-1">
              <Camera className="size-5" aria-hidden />
              {busy ? "Saving…" : "Add photo"}
            </span>
          </button>
          <input ref={file} type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} aria-label="Add photo" />
        </div>
      </div>
      <div className="mt-4 border-t border-line px-4 py-3">
        {done ? (
          <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
            <Check className="size-4" aria-hidden /> Done. The office has your report.
          </p>
        ) : (
          <Button
            variant="primary"
            className="h-11 w-full text-base"
            onClick={() => {
              if (notes !== (job.notes ?? "")) s.updateJob(job.id, { notes });
              s.updateJob(job.id, { status: "Done" }, `${c?.name} marked done. Report sent to the office for a check.`);
              s.draftReport(job.id);
            }}
          >
            <Check className="size-4" aria-hidden /> Mark job done
          </Button>
        )}
      </div>
    </li>
  );
}

export function MyJobsPage() {
  const s = useStore();
  const [me, setMe] = useState(() => localStorage.getItem(TECH_KEY) ?? s.snap.technicians[0]?.id ?? "");
  const pick = (id: string) => {
    setMe(id);
    localStorage.setItem(TECH_KEY, id);
  };
  const tech = s.tech(me);
  const jobs = s.snap.jobs.filter((j) => j.techId === me && j.date === s.today && j.start).sort((a, b) => a.start!.localeCompare(b.start!));
  const onLeave = tech ? isOnLeave(s.snap, tech.id, s.today) : false;

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight">My jobs today</h1>
        <p className="text-sm text-stone-500">{fmtDay(s.today)}</p>
      </div>
      <div role="radiogroup" aria-label="Technician" className="mb-4 grid grid-cols-4 gap-1 rounded-lg border border-line bg-white p-1">
        {s.snap.technicians.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={me === t.id}
            onClick={() => pick(t.id)}
            className={`min-h-10 truncate rounded-md px-1 text-sm font-medium ${me === t.id ? "bg-accent text-white" : "text-stone-600 hover:bg-stone-100"}`}
          >
            {t.name}
          </button>
        ))}
      </div>
      {onLeave ? (
        <Empty>{tech?.name} is on leave today.</Empty>
      ) : jobs.length === 0 ? (
        <Empty>No jobs for {tech?.name} today.</Empty>
      ) : (
        <>
          <p className="num mb-2 text-sm text-stone-600">
            {jobs.length} {jobs.length === 1 ? "job" : "jobs"}, first at {jobs[0].start}
          </p>
          <ol className="space-y-3">
            {jobs.map((j, i) => (
              <JobCard key={j.id} job={j} n={i + 1} />
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
