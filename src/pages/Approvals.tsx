import { Check, FileText, MessageSquare, Pencil, Receipt } from "lucide-react";
import { useState } from "react";
import { Button, Empty, PageHeader } from "../components/ui";
import { useStore } from "../data/store";
import type { Approval } from "../data/types";
import { useDrawers } from "../lib/nav";

const KIND = {
  reply: { label: "Reply to customer", icon: MessageSquare },
  report: { label: "Service report", icon: FileText },
  invoice: { label: "Invoice", icon: Receipt },
};

function when(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" });
}

function DraftCard({ a }: { a: Approval }) {
  const s = useStore();
  const { openJob } = useDrawers();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(a.body);
  const K = KIND[a.kind];
  return (
    <article className="card overflow-hidden" aria-label={`${K.label} for ${a.to}`}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-3">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700">
          <K.icon className="size-3.5" aria-hidden /> {K.label}
        </span>
        <span className="text-sm font-medium">To {a.to}</span>
        {a.jobId && (
          <button type="button" onClick={() => openJob(a.jobId)} className="num text-xs text-stone-500 hover:text-accent hover:underline">
            {a.jobId}
          </button>
        )}
        <span className="num ml-auto text-xs text-stone-400">{when(a.createdAt)}</span>
      </header>
      <div className="px-4 py-3">
        {a.status === "waiting" && (
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
            <span className="size-1.5 rounded-full bg-amber-500" aria-hidden /> Draft, waiting for your OK
          </div>
        )}
        {editing ? (
          <textarea aria-label="Edit draft" className="input min-h-40 font-[inherit] leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} autoFocus />
        ) : (
          <p className="text-sm leading-relaxed whitespace-pre-wrap text-stone-800">{a.body}</p>
        )}
      </div>
      {a.status === "waiting" && (
        <footer className="flex flex-wrap justify-end gap-2 border-t border-line bg-stone-50/60 px-4 py-2.5">
          {editing ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => (setEditing(false), setBody(a.body))}>
                Cancel
              </Button>
              <Button size="sm" onClick={() => (s.editApproval(a.id, body), setEditing(false))}>
                Save changes
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" aria-hidden /> Edit
              </Button>
              <Button size="sm" variant="primary" onClick={() => s.approve(a.id)}>
                <Check className="size-3.5" aria-hidden /> Approve
              </Button>
            </>
          )}
        </footer>
      )}
    </article>
  );
}

export function ApprovalsPage() {
  const s = useStore();
  const waiting = s.local.approvals.filter((a) => a.status === "waiting");
  const done = s.local.approvals.filter((a) => a.status === "approved");
  return (
    <>
      <PageHeader title="Approvals" sub="Nothing goes to a customer until you approve it. Edit anything first if you like." />
      {waiting.length === 0 ? (
        <Empty>All caught up. New drafts will show here.</Empty>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {waiting.map((a) => (
            <DraftCard key={a.id} a={a} />
          ))}
        </div>
      )}
      {done.length > 0 && (
        <section className="mt-8" aria-labelledby="sent">
          <h2 id="sent" className="mb-3 text-base font-semibold">
            Approved and sent
          </h2>
          <ul className="card divide-y divide-line text-sm">
            {done.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-4 py-2.5">
                <Check className="size-4 text-accent" aria-hidden />
                <span className="flex-1">
                  {KIND[a.kind].label} to {a.to}
                </span>
                <span className="num text-xs text-stone-400">{a.approvedAt ? when(a.approvedAt) : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
