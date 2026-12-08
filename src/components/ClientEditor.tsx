import { ExternalLink, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore } from "../data/store";
import type { Client } from "../data/types";
import { fmtDate, money } from "../lib/dates";
import { useDrawers } from "../lib/nav";
import { useAddJob } from "./Forms";
import { Button, Field, StatusPill } from "./ui";

export const UNIT_OPTIONS = ["1 x window", "1 x split", "2 x split", "3 x split", "4 x split", "5 x split"];

export function ClientEditor({ client, compact = false }: { client: Client; compact?: boolean }) {
  const s = useStore();
  const { openJob } = useDrawers();
  const addJob = useAddJob();
  const up = (patch: Partial<Client>) => s.updateClient(client.id, patch);
  const jobs = s.snap.jobs.filter((j) => j.clientId === client.id).sort((a, b) => (b.date ?? "9").localeCompare(a.date ?? "9"));

  return (
    <div className="space-y-5">
      <div className={`grid gap-3 ${compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`}>
        <Field label="Name">
          <input className="input" defaultValue={client.name} key={`n${client.name}`} onBlur={(e) => e.target.value.trim() && e.target.value !== client.name && up({ name: e.target.value.trim() })} />
        </Field>
        <Field label="Phone">
          <input className="input num" type="tel" defaultValue={client.phone} key={`p${client.phone}`} onBlur={(e) => e.target.value !== client.phone && up({ phone: e.target.value })} />
        </Field>
        <Field label="Address" className="sm:col-span-2">
          <input className="input" defaultValue={client.address} key={`a${client.address}`} onBlur={(e) => e.target.value !== client.address && up({ address: e.target.value })} />
        </Field>
        <Field label="Units">
          <select className="input" value={client.units} onChange={(e) => up({ units: e.target.value })}>
            {[...new Set([...UNIT_OPTIONS, client.units])].map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </Field>
        <Field label="Service contract">
          <select className="input" value={client.contract ? "yes" : "no"} onChange={(e) => up({ contract: e.target.value === "yes" })}>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </Field>
        {client.contract && (
          <Field label="Renewal date">
            <input type="date" className="input num" value={client.renewalDate ?? ""} onChange={(e) => up({ renewalDate: e.target.value || undefined })} />
          </Field>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Jobs</h3>
          <Button size="sm" onClick={() => addJob({ clientId: client.id })}>
            <Plus className="size-3.5" aria-hidden /> Add job
          </Button>
        </div>
        {jobs.length === 0 ? (
          <p className="text-sm text-stone-500">No jobs yet.</p>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {jobs.map((j) => (
              <li key={j.id}>
                <button type="button" onClick={() => openJob(j.id)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-stone-50">
                  <span className="min-w-0">
                    <span className="num block font-medium">{j.date ? fmtDate(j.date) : "Not scheduled"}</span>
                    <span className="block truncate text-stone-500">
                      {j.service} · {s.tech(j.techId)?.name ?? "No technician"}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="num text-stone-600">{money(j.price)}</span>
                    <StatusPill status={j.status} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {compact && (
        <Link to={`/clients/${client.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-accent hover:bg-accent-soft">
          Open full page <ExternalLink className="size-3.5" aria-hidden />
        </Link>
      )}
      <p className="text-xs text-stone-500">Changes update this client's row in the Clients sheet.</p>
    </div>
  );
}
