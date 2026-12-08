import { ArrowDown, ArrowLeft, ArrowUp, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { JobEditor } from "../components/JobEditor";
import { Button, Empty, PageHeader, StatusSelect } from "../components/ui";
import { useAddJob } from "../components/Forms";
import { useStore } from "../data/store";
import { STATUSES, type Job } from "../data/types";
import { addDays, endTime, fmtDate, fmtDay, money, startOfWeek } from "../lib/dates";
import { useDrawers } from "../lib/nav";
import { NotFound } from "./NotFound";

type Col = "date" | "customer" | "address" | "unit" | "tech" | "last" | "price" | "status" | "next";
const COLS: { key: Col; label: string; right?: boolean }[] = [
  { key: "date", label: "Date" },
  { key: "customer", label: "Customer" },
  { key: "address", label: "Address" },
  { key: "unit", label: "Unit" },
  { key: "tech", label: "Technician" },
  { key: "last", label: "Last service" },
  { key: "price", label: "Price", right: true },
  { key: "status", label: "Status" },
  { key: "next", label: "Next visit" },
];

export function JobsPage() {
  const s = useStore();
  const { openJob } = useDrawers();
  const addJob = useAddJob();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [tech, setTech] = useState("");
  const [period, setPeriod] = useState("month");
  const [sort, setSort] = useState<{ col: Col; dir: 1 | -1 }>({ col: "date", dir: 1 });

  const rows = useMemo(() => {
    const val = (j: Job, col: Col): string | number => {
      const c = s.client(j.clientId);
      switch (col) {
        case "date":
          return `${j.date ?? "9999"} ${j.start ?? ""}`;
        case "customer":
          return c?.name ?? "";
        case "address":
          return c?.address ?? "";
        case "unit":
          return j.service;
        case "tech":
          return s.tech(j.techId)?.name ?? "~";
        case "last":
          return j.lastService ?? "";
        case "price":
          return j.price;
        case "status":
          return STATUSES.indexOf(j.status);
        case "next":
          return j.nextVisit ?? "9999";
      }
    };
    const wk = startOfWeek(s.today);
    const month = s.today.slice(0, 7);
    const needle = q.trim().toLowerCase();
    return s.snap.jobs
      .filter((j) => {
        if (status && j.status !== status) return false;
        if (tech === "none" ? j.techId : tech && j.techId !== tech) return false;
        if (period === "today" && j.date !== s.today) return false;
        if (period === "week" && (!j.date || j.date < wk || j.date > addDays(wk, 6))) return false;
        if (period === "month" && j.date && j.date.slice(0, 7) !== month) return false;
        if (period === "upcoming" && j.date && j.date < s.today) return false;
        if (needle) {
          const c = s.client(j.clientId);
          const hay = `${j.id} ${c?.name} ${c?.address} ${c?.phone} ${j.service}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const x = val(a, sort.col);
        const y = val(b, sort.col);
        const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
        return r * sort.dir || a.id.localeCompare(b.id);
      });
  }, [s, q, status, tech, period, sort]);

  const total = rows.reduce((m, j) => m + j.price, 0);
  const toggle = (col: Col) => setSort((p) => (p.col === col ? { col, dir: (p.dir * -1) as 1 | -1 } : { col, dir: 1 }));

  return (
    <>
      <PageHeader
        title="Job tracker"
        sub="One row per job. The same rows live in the Jobs tab of the Google Sheet."
        actions={
          <Button variant="primary" onClick={() => addJob()}>
            Add job
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative w-full sm:w-64">
          <span className="sr-only">Search jobs</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
          <input className="input pl-8" placeholder="Search name, address, job ID" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select aria-label="Period" className="input w-auto" value={period} onChange={(e) => setPeriod(e.target.value)}>
          <option value="month">This month</option>
          <option value="week">This week</option>
          <option value="today">Today</option>
          <option value="upcoming">From today on</option>
          <option value="all">All dates</option>
        </select>
        <select aria-label="Status" className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select aria-label="Technician" className="input w-auto" value={tech} onChange={(e) => setTech(e.target.value)}>
          <option value="">All technicians</option>
          {s.snap.technicians.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
          <option value="none">Not assigned</option>
        </select>
        <span className="num ml-auto text-sm text-stone-500">
          {rows.length} jobs · {money(total)}
        </span>
      </div>

      {rows.length === 0 ? (
        <Empty>No jobs match these filters.</Empty>
      ) : (
        <div className="card max-h-[calc(100dvh-230px)] overflow-auto">
          <table className="num w-full min-w-[1060px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                {COLS.map((c) => (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={sort.col === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
                    className={`sticky top-0 z-10 border-b border-line bg-stone-50 px-2.5 py-2 text-xs font-semibold text-stone-600 ${c.right ? "text-right" : "text-left"}`}
                  >
                    <button type="button" onClick={() => toggle(c.key)} className="inline-flex items-center gap-1 hover:text-stone-900">
                      {c.label}
                      {sort.col === c.key && (sort.dir === 1 ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((j) => {
                const c = s.client(j.clientId);
                return (
                  <tr key={j.id} onClick={() => openJob(j.id)} className="cursor-pointer hover:bg-stone-50 [&>td]:border-b [&>td]:border-line">
                    <td className="px-2.5 py-2 whitespace-nowrap">
                      {j.date ? fmtDate(j.date) : <span className="text-stone-400">Not set</span>}
                      {j.start && <span className="ml-1.5 text-xs text-stone-400">{j.start}</span>}
                    </td>
                    <td className="px-2.5 py-2 font-medium whitespace-nowrap">
                      <button type="button" className="text-left hover:text-accent hover:underline" onClick={(e) => (e.stopPropagation(), openJob(j.id))}>
                        {c?.name}
                      </button>
                    </td>
                    <td className="max-w-[220px] truncate px-2.5 py-2 text-stone-600" title={c?.address}>
                      {c?.address.split(", Singapore")[0]}
                    </td>
                    <td className="px-2.5 py-2 whitespace-nowrap">{j.service}</td>
                    <td className="px-2.5 py-2 whitespace-nowrap">{s.tech(j.techId)?.name ?? <span className="text-stone-400">Not assigned</span>}</td>
                    <td className="px-2.5 py-2 whitespace-nowrap text-stone-600">{fmtDate(j.lastService)}</td>
                    <td className="px-2.5 py-2 text-right whitespace-nowrap">{money(j.price)}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <StatusSelect value={j.status} onChange={(st) => s.updateJob(j.id, { status: st })} label={`Status for ${c?.name}`} />
                    </td>
                    <td className="px-2.5 py-2 whitespace-nowrap text-stone-600">{fmtDate(j.nextVisit)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function JobPage() {
  const { id } = useParams();
  const s = useStore();
  const { openClient } = useDrawers();
  const job = s.job(id);
  if (!job) return <NotFound what="job" />;
  const c = s.client(job.clientId);
  const t = s.tech(job.techId);
  const photos = s.local.photos[job.id] ?? [];
  const steps: { label: string; done: boolean; when?: string }[] = [
    { label: "Enquiry logged", done: true },
    { label: "Booked", done: job.status !== "New", when: job.date && job.start ? `${fmtDay(job.date)}, ${job.start} to ${endTime(job.start, job.durationMins)}` : undefined },
    { label: "Job done", done: ["Done", "Invoice sent", "Paid"].includes(job.status) },
    { label: "Invoice sent", done: ["Invoice sent", "Paid"].includes(job.status), when: job.invoiceSentAt && `${job.invoiceNo}, ${fmtDate(job.invoiceSentAt)}` },
    { label: "Paid", done: job.status === "Paid", when: fmtDate(job.paidAt) },
  ];
  return (
    <>
      <Link to="/jobs" className="mb-3 inline-flex items-center gap-1 text-sm text-stone-500 hover:text-stone-900">
        <ArrowLeft className="size-3.5" aria-hidden /> Job tracker
      </Link>
      <PageHeader title={`${c?.name ?? "Job"}, ${job.service}`} sub={<span className="num">{job.id}</span>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="card p-5">
          <JobEditor job={job} />
        </div>
        <aside className="space-y-4">
          <div className="card p-4 text-sm">
            <h2 className="mb-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">Customer</h2>
            <button type="button" className="font-medium hover:text-accent hover:underline" onClick={() => openClient(c?.id)}>
              {c?.name}
            </button>
            <div className="mt-1 text-stone-600">{c?.address}</div>
            <div className="num mt-1 text-stone-600">{c?.phone}</div>
            <div className="mt-2 text-stone-600">
              {c?.contract ? `Service contract, renews ${fmtDate(c.renewalDate)}` : "No service contract"}
            </div>
          </div>
          <div className="card p-4 text-sm">
            <h2 className="mb-3 text-xs font-semibold tracking-wide text-stone-500 uppercase">Progress</h2>
            <ol className="space-y-3">
              {steps.map((st) => (
                <li key={st.label} className="flex gap-2.5">
                  <span className={`mt-1 size-2.5 shrink-0 rounded-full ${st.done ? "bg-accent" : "border border-stone-300 bg-white"}`} aria-hidden />
                  <span>
                    <span className={st.done ? "font-medium" : "text-stone-500"}>{st.label}</span>
                    {st.done && st.when && <span className="num block text-xs text-stone-500">{st.when}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="card p-4 text-sm">
            <h2 className="mb-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">Technician</h2>
            <div className="font-medium">{t?.name ?? "Not assigned"}</div>
            {t && <div className="num text-stone-600">{t.phone}</div>}
            <h3 className="mt-3 mb-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">Photos</h3>
            {photos.length ? (
              <div className="grid grid-cols-3 gap-1.5">
                {photos.map((p, i) => (
                  <img key={i} src={p} alt={`Job photo ${i + 1}`} className="aspect-square w-full rounded object-cover" />
                ))}
              </div>
            ) : (
              <p className="text-stone-500">No photos yet. The technician adds them from My jobs today.</p>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
