import { CheckCircle2, Receipt } from "lucide-react";
import { useState } from "react";
import { Button, Empty, PageHeader, Stat, StatusPill } from "../components/ui";
import { useStore } from "../data/store";
import { diffDays, fmtDate, money } from "../lib/dates";
import { useDrawers } from "../lib/nav";

const TABS = [
  { key: "open", label: "Waiting for payment", statuses: ["Invoice sent"] },
  { key: "todo", label: "To invoice", statuses: ["Done"] },
  { key: "paid", label: "Paid", statuses: ["Paid"] },
  { key: "all", label: "All", statuses: ["Done", "Invoice sent", "Paid"] },
] as const;

export function InvoicesPage() {
  const s = useStore();
  const { openJob } = useDrawers();
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("open");
  const statuses: readonly string[] = TABS.find((t) => t.key === tab)!.statuses;
  const jobs = s.snap.jobs.filter((j) => statuses.includes(j.status)).sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  const sum = (st: string) => s.snap.jobs.filter((j) => j.status === st);
  const month = s.today.slice(0, 7);
  const paidMonth = s.snap.jobs.filter((j) => j.status === "Paid" && j.paidAt?.slice(0, 7) === month);
  const drafts = new Set(s.local.approvals.filter((a) => a.kind === "invoice" && a.status === "waiting").map((a) => a.jobId));

  return (
    <>
      <PageHeader title="Invoices and payments" sub="Invoices go out after your OK. Mark them paid by hand when the money comes in." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Waiting for payment" value={money(sum("Invoice sent").reduce((m, j) => m + j.price, 0))} hint={`${sum("Invoice sent").length} invoices`} />
        <Stat label="Done, not yet invoiced" value={money(sum("Done").reduce((m, j) => m + j.price, 0))} hint={`${sum("Done").length} jobs`} />
        <Stat label="Paid this month" value={money(paidMonth.reduce((m, j) => m + j.price, 0))} hint={`${paidMonth.length} invoices`} accent />
      </div>

      <div role="tablist" aria-label="Invoice status" className="mt-6 mb-3 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap ${tab === t.key ? "border-accent text-accent-strong" : "border-transparent text-stone-500 hover:text-stone-900"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {jobs.length === 0 ? (
        <Empty>Nothing here right now.</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="num w-full min-w-[760px] text-sm">
            <thead className="bg-stone-50 text-left text-xs font-semibold text-stone-600">
              <tr>
                <th scope="col" className="px-3 py-2">Invoice</th>
                <th scope="col" className="px-3 py-2">Customer</th>
                <th scope="col" className="px-3 py-2">Job date</th>
                <th scope="col" className="px-3 py-2 text-right">Amount</th>
                <th scope="col" className="px-3 py-2">Status</th>
                <th scope="col" className="px-3 py-2">Sent</th>
                <th scope="col" className="px-3 py-2">Waiting</th>
                <th scope="col" className="px-3 py-2"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {jobs.map((j) => {
                const c = s.client(j.clientId);
                const days = j.invoiceSentAt && j.status === "Invoice sent" ? diffDays(s.today, j.invoiceSentAt) : null;
                return (
                  <tr key={j.id} className="hover:bg-stone-50">
                    <td className="px-3 py-2.5 whitespace-nowrap">{j.invoiceNo ?? <span className="text-stone-400">Not yet</span>}</td>
                    <td className="px-3 py-2.5">
                      <button type="button" onClick={() => openJob(j.id)} className="font-medium hover:text-accent hover:underline">
                        {c?.name}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{fmtDate(j.date)}</td>
                    <td className="px-3 py-2.5 text-right">{money(j.price)}</td>
                    <td className="px-3 py-2.5">
                      <StatusPill status={j.status} />
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{fmtDate(j.invoiceSentAt)}</td>
                    <td className={`px-3 py-2.5 whitespace-nowrap ${days !== null && days > 7 ? "font-medium text-amber-700" : ""}`}>
                      {days !== null ? `${days} ${days === 1 ? "day" : "days"}` : j.paidAt ? `Paid ${fmtDate(j.paidAt)}` : ""}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {j.status === "Done" &&
                        (drafts.has(j.id) ? (
                          <span className="text-xs text-stone-500">Draft waiting for your OK</span>
                        ) : (
                          <Button size="sm" onClick={() => s.draftInvoice(j.id)}>
                            <Receipt className="size-3.5" aria-hidden /> Draft invoice
                          </Button>
                        ))}
                      {j.status === "Invoice sent" && (
                        <Button size="sm" variant="primary" onClick={() => s.updateJob(j.id, { status: "Paid" }, `${c?.name} marked paid.`)}>
                          <CheckCircle2 className="size-3.5" aria-hidden /> Mark paid
                        </Button>
                      )}
                    </td>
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
