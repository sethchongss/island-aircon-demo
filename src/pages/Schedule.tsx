import { isOnLeave } from "../lib/leave";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ChevronLeft, ChevronRight, GripHorizontal } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../data/store";
import type { Job } from "../data/types";
import { addDays, dayName, endTime, fmtDate, fmtDay, fromMins, parseISO, startOfWeek, toMins } from "../lib/dates";
import { useDrawers } from "../lib/nav";
import { Button, PageHeader } from "../components/ui";
import { useAddJob } from "../components/Forms";

function useIsPhone() {
  const q = "(max-width: 639px)";
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setPhone(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return phone;
}

const DAY_START = 8 * 60;
const DAY_END = 19 * 60;
const HOUR_PX = 56;
const PX_PER_MIN = HOUR_PX / 60;
const SNAP = 15;
const GRID_H = ((DAY_END - DAY_START) / 60) * HOUR_PX;
const HOURS = Array.from({ length: (DAY_END - DAY_START) / 60 + 1 }, (_, i) => 8 + i);

type View = "day" | "week";

function laneId(date: string, techId: string) {
  return `${date}|${techId}`;
}

function snapStart(offsetPx: number, duration: number) {
  const raw = offsetPx / PX_PER_MIN;
  const snapped = Math.round(raw / SNAP) * SNAP;
  return Math.min(Math.max(DAY_START + snapped, DAY_START), DAY_END - Math.min(duration, DAY_END - DAY_START));
}

function JobCardBody({ job, compact, duration, phone = false }: { job: Job; compact: boolean; duration: number; phone?: boolean }) {
  const s = useStore();
  const c = s.client(job.clientId);
  const t = s.tech(job.techId);
  const short = duration <= 45;
  if (compact)
    return (
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[11px] font-semibold" title={c?.name}>
          {c?.name.replace(/^(Mr|Mrs|Ms|Mdm|Dr)\s+/, "")}
        </div>
        {!short && <div className="num truncate text-[10px] opacity-75">{job.start}</div>}
      </div>
    );
  return (
    <div className="min-w-0 leading-snug">
      <div className="text-[13px] font-semibold">
        {phone ? (
          <>
            <div className="truncate">{job.service.includes("chemical") ? "Chemical wash" : "Servicing"}</div>
            <div className="truncate">{c?.name}</div>
          </>
        ) : (
          <span className="block truncate">
            {job.service.includes("chemical") ? "Chemical wash" : "Servicing"}, {c?.name}
          </span>
        )}
      </div>
      {!short && <div className="truncate text-xs opacity-80">{c?.address.split(", Singapore")[0]}</div>}
      {!short && (
        <div className="num truncate text-xs opacity-80">
          {t?.name ?? "No technician"} · {job.start} to {endTime(job.start!, duration)}
        </div>
      )}
    </div>
  );
}

function GridJob({ job, compact, colour, dimmed }: { job: Job; compact: boolean; colour: string; dimmed: boolean }) {
  const s = useStore();
  const { openJob } = useDrawers();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: job.id, data: { job } });
  const phone = useIsPhone();
  const [resizeDur, setResizeDur] = useState<number | null>(null);
  const duration = resizeDur ?? job.durationMins;
  const top = (toMins(job.start!) - DAY_START) * PX_PER_MIN;
  const height = Math.max(duration * PX_PER_MIN - 2, 18);

  const startResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const y0 = e.clientY;
    const d0 = job.durationMins;
    const max = DAY_END - toMins(job.start!);
    let cur = d0;
    const move = (ev: PointerEvent) => {
      cur = Math.min(Math.max(Math.round((d0 + (ev.clientY - y0) / PX_PER_MIN) / SNAP) * SNAP, 30), max);
      setResizeDur(cur);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setResizeDur(null);
      if (cur !== d0) s.updateJob(job.id, { durationMins: cur });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      role="button"
      data-job={job.id}
      aria-label={`${s.client(job.clientId)?.name}, ${job.start} to ${endTime(job.start!, duration)}. Drag to move, or press Enter to open.`}
      onClick={() => openJob(job.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openJob(job.id);
        }
      }}
      className={`group absolute right-0.5 left-0.5 cursor-grab touch-manipulation overflow-hidden rounded-md border border-black/5 text-stone-900 shadow-xs select-none hover:shadow-md active:cursor-grabbing ${compact ? "px-1 py-0.5" : "px-2 py-1.5"} ${isDragging ? "opacity-30" : ""} ${dimmed ? "opacity-60" : ""}`}
      style={{ top, height, background: colour }}
    >
      <JobCardBody job={job} compact={compact} duration={duration} phone={phone} />
      {job.status !== "Booked" && !compact && (
        <span className="absolute top-1.5 right-1.5 rounded bg-white/70 px-1 text-[10px] font-medium text-stone-600">{job.status}</span>
      )}
      <div
        onPointerDown={startResize}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        aria-hidden
        title="Drag to change the length"
        className="absolute inset-x-0 bottom-0 flex h-2.5 cursor-ns-resize touch-none items-center justify-center opacity-0 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-60"
      >
        <GripHorizontal className="size-3 text-stone-600" />
      </div>
    </div>
  );
}

function Lane({
  date,
  techId,
  onLeave,
  jobs,
  compact,
  colour,
  preview,
}: {
  date: string;
  techId: string;
  onLeave: boolean;
  jobs: Job[];
  compact: boolean;
  colour: string;
  preview: { start: number; duration: number } | null;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: laneId(date, techId), data: { date, techId, onLeave } });
  return (
    <div
      ref={setNodeRef}
      data-lane={laneId(date, techId)}
      data-on-leave={onLeave ? "true" : undefined}
      className={`relative border-l border-line ${onLeave ? "bg-stone-100 [background-image:repeating-linear-gradient(45deg,transparent_0_6px,rgb(255_255_255/0.7)_6px_12px)]" : isOver ? "bg-accent-soft/60" : ""}`}
      style={{ height: GRID_H }}
    >
      {onLeave && !compact && (
        <div className="absolute inset-x-0 top-2 text-center text-xs font-medium text-stone-500">On leave</div>
      )}
      {preview && (
        <div
          className="pointer-events-none absolute right-0.5 left-0.5 z-10 rounded-md border-2 border-dashed border-accent bg-accent/10"
          style={{ top: (preview.start - DAY_START) * PX_PER_MIN, height: preview.duration * PX_PER_MIN - 2 }}
        >
          <span className="num absolute top-0.5 left-1 rounded bg-accent px-1 text-[10px] font-semibold text-white">{fromMins(preview.start)}</span>
        </div>
      )}
      {jobs.map((j) => (
        <GridJob key={j.id} job={j} compact={compact} colour={colour} dimmed={j.status === "Paid" || j.status === "Invoice sent" || j.status === "Done"} />
      ))}
    </div>
  );
}

function TrayJob({ job }: { job: Job }) {
  const s = useStore();
  const addJob = useAddJob();
  const { openJob } = useDrawers();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: job.id, data: { job } });
  const c = s.client(job.clientId);
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      role="button"
      onClick={() => openJob(job.id)}
      className={`w-60 shrink-0 cursor-grab rounded-md border border-dashed border-stone-300 bg-white px-2.5 py-2 text-sm shadow-xs select-none hover:border-accent ${isDragging ? "opacity-30" : ""}`}
      style={{ height: job.durationMins * PX_PER_MIN - 2, maxHeight: 64 }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-semibold">{c?.name}</div>
          <div className="truncate text-xs text-stone-500">
            {job.service} · <span className="num">{job.id}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => (e.stopPropagation(), addJob({ jobId: job.id }))}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="shrink-0 rounded-md border border-accent/40 bg-accent-soft px-2 py-1 text-xs font-medium text-accent-strong hover:bg-accent hover:text-white"
          aria-label={`Book ${c?.name}: pick a time and who goes`}
        >
          Book
        </button>
      </div>
    </div>
  );
}

export function SchedulePage() {
  const s = useStore();
  const [view, setView] = useState<View>(() => (typeof window !== "undefined" && window.innerWidth < 768 ? "day" : "week"));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ lane: string; start: number; duration: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const days = useMemo(() => {
    if (view === "day") return [s.today];
    const mon = startOfWeek(s.today);
    return Array.from({ length: 6 }, (_, i) => addDays(mon, i)); // Mon to Sat
  }, [view, s.today]);
  const techs = s.snap.technicians;
  const compact = view === "week";
  const narrow = useIsPhone();
  const laneMin = compact ? 46 : narrow ? 128 : 150;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [view]);

  const activeJob = activeId ? s.job(activeId) : undefined;
  const unscheduled = s.snap.jobs.filter((j) => !j.date || !j.start || !j.techId);

  const target = (e: DragMoveEvent | DragEndEvent) => {
    const job = e.active.data.current?.job as Job | undefined;
    const rect = e.active.rect.current.translated;
    if (!job || !rect || !e.over) return null;
    const { date, techId, onLeave } = e.over.data.current as { date: string; techId: string; onLeave: boolean };
    return { job, date, techId, onLeave, start: snapStart(rect.top - e.over.rect.top, job.durationMins), lane: String(e.over.id) };
  };

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragMove = (e: DragMoveEvent) => {
    const t = target(e);
    setPreview(t && !t.onLeave ? { lane: t.lane, start: t.start, duration: t.job.durationMins } : null);
  };
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    setPreview(null);
    const t = target(e);
    if (!t) return;
    const tech = s.tech(t.techId);
    if (t.onLeave) {
      s.toast(`${tech?.name} is on leave on ${fmtDate(t.date)}. Pick someone else.`);
      return;
    }
    const start = fromMins(t.start);
    if (t.job.date === t.date && t.job.start === start && t.job.techId === t.techId) return;
    s.updateJob(t.job.id, { date: t.date, start, techId: t.techId });
  };

  const step = view === "day" ? 1 : 7;
  const title = view === "day" ? fmtDay(s.today) : `Week of ${fmtDate(days[0])}`;

  return (
    <>
      <PageHeader
        title="Schedule"
        sub="Drag a job to change its time or technician. Drag its bottom edge to change the length."
        actions={
          <>
            <div role="tablist" aria-label="View" className="inline-flex rounded-md border border-line bg-white p-0.5 shadow-xs">
              {(["day", "week"] as View[]).map((v) => (
                <button
                  key={v}
                  role="tab"
                  type="button"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={`rounded px-3 py-1 text-sm font-medium capitalize ${view === v ? "bg-accent text-white" : "text-stone-600 hover:text-stone-900"}`}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="inline-flex items-center gap-1">
              <Button size="sm" variant="ghost" aria-label={`Previous ${view}`} onClick={() => s.setToday(addDays(s.today, -step))}>
                <ChevronLeft className="size-4" />
              </Button>
              <span className="num min-w-36 text-center text-sm font-medium">{title}</span>
              <Button size="sm" variant="ghost" aria-label={`Next ${view}`} onClick={() => s.setToday(addDays(s.today, step))}>
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </>
        }
      />

      <DndContext sensors={sensors} onDragStart={onDragStart} onDragMove={onDragMove} onDragEnd={onDragEnd} onDragCancel={() => (setActiveId(null), setPreview(null))}>
        {unscheduled.length > 0 && (
          <section aria-label="Waiting to be booked" className="mb-4 rounded-xl border border-dashed border-stone-300 bg-white/60 p-3">
            <div className="mb-2 text-xs font-medium text-stone-600">Waiting to be booked ({unscheduled.length}). Press Book to pick a time and who goes, or drag onto a technician.</div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {unscheduled.map((j) => (
                <TrayJob key={j.id} job={j} />
              ))}
            </div>
          </section>
        )}

        <div className="card overflow-hidden">
          <div ref={scroller} className="max-h-[calc(100dvh-220px)] min-h-[420px] overflow-auto overscroll-contain">
            <div style={{ minWidth: 56 + days.length * techs.length * laneMin }}>
              {/* Header */}
              <div className="sticky top-0 z-20 flex border-b border-line bg-white">
                <div className="sticky left-0 z-10 w-14 shrink-0 bg-white" />
                {days.map((d) => {
                  const isToday = d === s.today;
                  return (
                    <div key={d} className="flex-1 border-l border-line">
                      {compact && (
                        <div className="flex items-center justify-center gap-1.5 pt-2 pb-1">
                          <span className="text-[11px] font-medium tracking-wide text-stone-500 uppercase">{dayName(d)}</span>
                          <span
                            className={`num grid size-7 place-items-center rounded-full text-sm font-semibold ${isToday ? "bg-accent text-white" : "text-stone-800"}`}
                          >
                            {parseISO(d).getUTCDate()}
                          </span>
                        </div>
                      )}
                      <div className="flex">
                        {techs.map((t) => {
                          const leave = isOnLeave(s.snap, t.id, d);
                          return (
                            <div key={t.id} className={`flex-1 truncate px-1 py-1.5 text-center ${compact ? "text-[10px]" : "text-sm"} font-medium ${leave ? "text-stone-400" : "text-stone-700"}`} style={{ minWidth: laneMin }}>
                              {!compact && <span className="mr-1.5 inline-block size-2 rounded-full align-middle" style={{ background: t.colour, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / .15)" }} />}
                              {compact ? t.name.split(" ")[0].slice(0, 6) : t.name}
                              {!compact && leave && <span className="ml-1 text-xs font-normal">(on leave)</span>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Body */}
              <div className="relative flex">
                <div className="sticky left-0 z-10 w-14 shrink-0 bg-white" style={{ height: GRID_H }}>
                  {HOURS.slice(0, -1).map((h, i) => (
                    <div key={h} className="num absolute right-2 -translate-y-1/2 text-[11px] text-stone-400" style={{ top: i * HOUR_PX + (i === 0 ? 8 : 0) }}>
                      {`${h}:00`}
                    </div>
                  ))}
                </div>
                <div className="pointer-events-none absolute inset-0 left-14" aria-hidden>
                  {HOURS.map((h, i) => (
                    <div key={h} className="absolute inset-x-0 border-t border-line" style={{ top: i * HOUR_PX }} />
                  ))}
                  {HOURS.slice(0, -1).map((h, i) => (
                    <div key={`h${h}`} className="absolute inset-x-0 border-t border-dashed border-stone-100" style={{ top: i * HOUR_PX + HOUR_PX / 2 }} />
                  ))}
                </div>
                {days.map((d) => (
                  <div key={d} className={`flex flex-1 ${compact ? "border-l border-stone-300 first:border-l-0" : ""}`}>
                    {techs.map((t) => {
                      const id = laneId(d, t.id);
                      return (
                        <div key={t.id} className="flex-1" style={{ minWidth: laneMin }}>
                          <Lane
                            date={d}
                            techId={t.id}
                            onLeave={isOnLeave(s.snap, t.id, d)}
                            compact={compact}
                            colour={t.colour}
                            jobs={s.snap.jobs.filter((j) => j.date === d && j.techId === t.id && j.start)}
                            preview={preview && preview.lane === id ? preview : null}
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <DragOverlay dropAnimation={null}>
          {activeJob ? (
            <div
              className="cursor-grabbing rounded-md border border-black/10 px-2 py-1.5 text-stone-900 shadow-xl ring-2 ring-accent"
              style={{ height: activeJob.durationMins * PX_PER_MIN - 2, background: s.tech(activeJob.techId)?.colour ?? "#fff" }}
            >
              <JobCardBody job={{ ...activeJob, start: activeJob.start ?? "08:00" }} compact={compact} duration={activeJob.durationMins} phone={narrow} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
        {techs.map((t) => (
          <span key={t.id} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: t.colour, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / .12)" }} /> {t.name}
          </span>
        ))}
        <span>Faded jobs are done. Every move updates the calendar event and the Jobs sheet.</span>
      </div>
    </>
  );
}
