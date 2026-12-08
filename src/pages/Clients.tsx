import { ArrowLeft, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ClientEditor } from "../components/ClientEditor";
import { useAddClient, useAddJob } from "../components/Forms";
import { Button, Empty, PageHeader, StatusPill } from "../components/ui";
import { useStore } from "../data/store";
import { fmtDate, money } from "../lib/dates";
import { useDrawers } from "../lib/nav";
import { NotFound } from "./NotFound";

export function ClientsPage() {
  const s = useStore();
  const { openClient } = useDrawers();
  const addClient = useAddClient();
  const addJob = useAddJob();
  const [q, setQ] = useState("");
  const [contract, setContract] = useState("");

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return s.snap.clients
      .filter((c) => (contract === "yes" ? c.contract : contract === "no" ? !c.contract : true))
      .filter((c) => !needle || `${c.name} ${c.phone} ${c.address} ${c.id}`.toLowerCase().includes(needle))
      .map((c) => {
        const jobs = s.snap.jobs.filter((j) => j.clientId === c.id);
        const next = jobs.filter((j) => j.date && j.date >= s.today).sort((a, b) => a.date!.localeCompare(b.date!))[0];
        return { c, jobs, next };
      })
      .sort((a, b) => a.c.name.localeCompare(b.c.name));
  }, [s, q, contract]);

  return (
    <>
      <PageHeader
        title="Clients"
        sub={`${s.snap.clients.length} clients. The same list lives in the Clients tab of the Google Sheet.`}
        actions={
          <Button variant="primary" onClick={() => addClient()}>
            <Plus className="size-4" aria-hidden /> Add client
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap gap-2">
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Search clients</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
          <input className="input pl-8" placeholder="Search name, phone, address" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select aria-label="Contract" className="input w-auto" value={contract} onChange={(e) => setContract(e.target.value)}>
          <option value="">All clients</option>
          <option value="yes">With a service contract</option>
          <option value="no">No contract</option>
        </select>
      </div>
      {rows.length === 0 ? (
        <Empty>No clients match “{q}”.</Empty>
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-line">
            {rows.map(({ c, jobs, next }) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50">
                <button type="button" onClick={() => openClient(c.id)} className="grid min-w-0 flex-1 gap-x-4 text-left text-sm sm:grid-cols-[180px_1fr_120px_170px] sm:items-center">
                  <span className="truncate font-medium">{c.name}</span>
                  <span className="truncate text-stone-600">{c.address.split(", Singapore")[0]}</span>
                  <span className="num hidden text-stone-600 sm:block">{c.phone}</span>
                  <span className="text-stone-600">
                    <span className="sm:hidden">{c.units} · </span>
                    {c.contract ? <span className="num">Contract, renews {fmtDate(c.renewalDate)}</span> : <span className="text-stone-400">No contract</span>}
                  </span>
                </button>
                <span className="num hidden w-28 text-right text-xs text-stone-500 lg:block">
                  {jobs.length} {jobs.length === 1 ? "job" : "jobs"}
                  {next?.date ? <span className="block">Next {fmtDate(next.date)}</span> : null}
                </span>
                <Button size="sm" variant="ghost" onClick={() => addJob({ clientId: c.id })} aria-label={`Add job for ${c.name}`}>
                  <Plus className="size-3.5" aria-hidden /> <span className="hidden sm:inline">Job</span>
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export function ClientPage() {
  const { id } = useParams();
  const s = useStore();
  const client = s.client(id);
  if (!client) return <NotFound what="client" />;
  const jobs = s.snap.jobs.filter((j) => j.clientId === client.id);
  const paid = jobs.filter((j) => j.status === "Paid").reduce((m, j) => m + j.price, 0);
  const owed = jobs.filter((j) => j.status === "Invoice sent").reduce((m, j) => m + j.price, 0);
  const next = jobs.filter((j) => j.date && j.date >= s.today).sort((a, b) => a.date!.localeCompare(b.date!))[0];
  return (
    <>
      <Link to="/clients" className="mb-3 inline-flex items-center gap-1 text-sm text-stone-500 hover:text-stone-900">
        <ArrowLeft className="size-3.5" aria-hidden /> Clients
      </Link>
      <PageHeader title={client.name} sub={<span className="num">{client.id} · client since {fmtDate(client.createdAt)}</span>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="card p-5">
          <ClientEditor client={client} />
        </div>
        <aside className="space-y-4">
          <div className="card divide-y divide-line text-sm">
            <div className="flex justify-between px-4 py-2.5">
              <span className="text-stone-500">Jobs</span>
              <span className="num font-medium">{jobs.length}</span>
            </div>
            <div className="flex justify-between px-4 py-2.5">
              <span className="text-stone-500">Paid</span>
              <span className="num font-medium">{money(paid)}</span>
            </div>
            <div className="flex justify-between px-4 py-2.5">
              <span className="text-stone-500">Owed</span>
              <span className="num font-medium">{money(owed)}</span>
            </div>
            <div className="flex justify-between px-4 py-2.5">
              <span className="text-stone-500">Next visit</span>
              <span className="num font-medium">{next ? fmtDate(next.date) : "None booked"}</span>
            </div>
          </div>
          {next && (
            <div className="card p-4 text-sm">
              <div className="mb-1 text-xs font-semibold tracking-wide text-stone-500 uppercase">Next job</div>
              <div className="num font-medium">
                {fmtDate(next.date)}, {next.start}
              </div>
              <div className="text-stone-600">
                {next.service} · {s.tech(next.techId)?.name ?? "No technician"}
              </div>
              <div className="mt-2">
                <StatusPill status={next.status} />
              </div>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
