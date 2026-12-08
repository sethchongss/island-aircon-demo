import { ExternalLink, MapPin, Phone, Receipt, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore } from "../data/store";
import { SERVICES, serviceFor, type Job } from "../data/types";
import { endTime, fmtDate, fmtDay, money } from "../lib/dates";
import { DURATION_OPTIONS, TIME_OPTIONS, fmtDuration, useDrawers } from "../lib/nav";
import { Button, Field, StatusSelect } from "./ui";

export function JobTitle({ job }: { job: Job }) {
  const { client } = useStore();
  return (
    <div className="min-w-0">
      <div className="num text-xs font-medium text-stone-500">{job.id}</div>
      <div className="truncate text-base font-semibold">{client(job.clientId)?.name ?? "Unknown client"}</div>
    </div>
  );
}

/** Inline editing for one job. Used in the drawer and on the full job page. */
export function JobEditor({ job, compact = false }: { job: Job; compact?: boolean }) {
  const s = useStore();
  const { openClient } = useDrawers();
  const c = s.client(job.clientId);
  const up = (patch: Partial<Job>) => s.updateJob(job.id, patch);
  const leave = job.date ? s.snap.technicians.filter((t) => t.leave.includes(job.date!)).map((t) => t.id) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusSelect value={job.status} onChange={(st) => up({ status: st })} />
        {job.date && job.start ? (
          <span className="num text-sm text-stone-600">
            {fmtDay(job.date)}, {job.start} to {endTime(job.start, job.durationMins)}
          </span>
        ) : (
          <span className="text-sm text-stone-500">Not scheduled yet</span>
        )}
      </div>

      {c && (
        <div className="rounded-lg bg-stone-50 p-3 text-sm">
          <button type="button" className="font-medium text-stone-900 hover:text-accent hover:underline" onClick={() => openClient(c.id)}>
            {c.name}
          </button>
          <div className="mt-1 flex items-start gap-1.5 text-stone-600">
            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <a className="hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address)}`}>
              {c.address}
            </a>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-stone-600">
            <Phone className="size-3.5" aria-hidden />
            <a className="num hover:underline" href={`tel:${c.phone.replace(/\s/g, "")}`}>
              {c.phone}
            </a>
          </div>
        </div>
      )}

      <div className={`grid gap-3 ${compact ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-3"}`}>
        <Field label="Date">
          <input type="date" className="input num" value={job.date ?? ""} onChange={(e) => up({ date: e.target.value || undefined })} />
        </Field>
        <Field label="Start">
          <select className="input num" value={job.start ?? ""} onChange={(e) => up({ start: e.target.value || undefined })}>
            <option value="">Not set</option>
            {TIME_OPTIONS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Length">
          <select className="input num" value={job.durationMins} onChange={(e) => up({ durationMins: Number(e.target.value) })}>
            {[...new Set([...DURATION_OPTIONS, job.durationMins])].sort((a, b) => a - b).map((d) => (
              <option key={d} value={d}>
                {fmtDuration(d)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Technician">
          <select className="input" value={job.techId ?? ""} onChange={(e) => up({ techId: e.target.value || undefined })}>
            <option value="">Not assigned</option>
            {s.snap.technicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {leave.includes(t.id) ? " (on leave)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Unit and service">
          <select
            className="input"
            value={job.service}
            onChange={(e) => {
              const sv = serviceFor(e.target.value);
              up({ service: e.target.value, ...(sv ? { price: sv.price, durationMins: sv.durationMins } : {}) });
            }}
          >
            {[...new Set([...SERVICES.map((x) => x.label), job.service])].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </Field>
        <Field label="Price (S$)">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            className="input num"
            defaultValue={job.price}
            key={`p-${job.price}`}
            onBlur={(e) => Number(e.target.value) !== job.price && up({ price: Number(e.target.value) || 0 })}
          />
        </Field>
        <Field label="Last service">
          <input type="date" className="input num" value={job.lastService ?? ""} onChange={(e) => up({ lastService: e.target.value || undefined })} />
        </Field>
        <Field label="Next visit">
          <input type="date" className="input num" value={job.nextVisit ?? ""} onChange={(e) => up({ nextVisit: e.target.value || undefined })} />
        </Field>
      </div>

      <Field label="Notes">
        <textarea
          className="input min-h-20"
          defaultValue={job.notes ?? ""}
          key={`n-${job.id}-${job.notes ?? ""}`}
          placeholder="Access, parking, what the customer said"
          onBlur={(e) => e.target.value !== (job.notes ?? "") && s.updateJob(job.id, { notes: e.target.value }, "Notes saved.")}
        />
      </Field>

      <div className="flex flex-wrap gap-2">
        {job.status === "Done" && (
          <Button onClick={() => s.draftInvoice(job.id)}>
            <Receipt className="size-4" aria-hidden /> Draft invoice
          </Button>
        )}
        {job.status === "Invoice sent" && (
          <Button variant="primary" onClick={() => s.updateJob(job.id, { status: "Paid" })}>
            <CheckCircle2 className="size-4" aria-hidden /> Mark paid
          </Button>
        )}
        {compact && (
          <Link to={`/jobs/${job.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-accent hover:bg-accent-soft">
            Open full page <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-4 text-sm">
        <dt className="text-stone-500">Price</dt>
        <dd className="num text-right font-medium">{money(job.price)}</dd>
        {job.invoiceNo && (
          <>
            <dt className="text-stone-500">Invoice</dt>
            <dd className="num text-right">
              {job.invoiceNo}
              {job.invoiceSentAt ? `, sent ${fmtDate(job.invoiceSentAt)}` : ""}
            </dd>
          </>
        )}
        {job.paidAt && (
          <>
            <dt className="text-stone-500">Paid</dt>
            <dd className="num text-right">{fmtDate(job.paidAt)}</dd>
          </>
        )}
      </dl>
      <p className="text-xs text-stone-500">
        Every change here updates the Jobs sheet row and the calendar event for <span className="num font-medium">{job.id}</span>.
      </p>
    </div>
  );
}
