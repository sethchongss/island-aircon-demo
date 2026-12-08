import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";
import { useStore } from "../data/store";
import { SERVICES, serviceFor, type Job } from "../data/types";
import { toMins } from "../lib/dates";
import { DURATION_OPTIONS, TIME_OPTIONS, fmtDuration, useDrawers } from "../lib/nav";
import { UNIT_OPTIONS } from "./ClientEditor";
import { Button, Field, Modal } from "./ui";

type JobPrefill = Partial<Pick<Job, "clientId" | "date" | "start" | "techId">>;
interface FormsCtx {
  addClient(): void;
  addJob(prefill?: JobPrefill): void;
}
const Ctx = createContext<FormsCtx>({ addClient() {}, addJob() {} });
export const useAddClient = () => useContext(Ctx).addClient;
export const useAddJob = () => useContext(Ctx).addJob;

export function FormsProvider({ children }: { children: ReactNode }) {
  const [clientOpen, setClientOpen] = useState(false);
  const [jobPrefill, setJobPrefill] = useState<JobPrefill | null>(null);
  return (
    <Ctx.Provider value={{ addClient: () => setClientOpen(true), addJob: (p) => setJobPrefill(p ?? {}) }}>
      {children}
      {clientOpen && <AddClientForm onClose={() => setClientOpen(false)} onAddJob={(id) => setJobPrefill({ clientId: id })} />}
      {jobPrefill && <AddJobForm prefill={jobPrefill} onClose={() => setJobPrefill(null)} />}
    </Ctx.Provider>
  );
}

function AddClientForm({ onClose, onAddJob }: { onClose: () => void; onAddJob: (id: string) => void }) {
  const s = useStore();
  const { openClient } = useDrawers();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+65 ");
  const [address, setAddress] = useState("");
  const [units, setUnits] = useState("2 x split");
  const [contract, setContract] = useState(false);
  const [renewal, setRenewal] = useState("");
  const [thenJob, setThenJob] = useState(true);
  const [err, setErr] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim() || phone.replace(/\D/g, "").length < 8) {
      setErr("Please fill in the name, a phone number and the address.");
      return;
    }
    if (contract && !renewal) {
      setErr("Please pick the contract renewal date.");
      return;
    }
    const c = s.addClient({
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      units,
      contract,
      renewalDate: contract ? renewal : undefined,
    });
    onClose();
    if (thenJob) onAddJob(c.id);
    else openClient(c.id);
  };

  return (
    <Modal open onClose={onClose} title="Add client">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Name">
          <input className="input" autoFocus autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mdm Tan" />
        </Field>
        <Field label="Phone">
          <input className="input num" type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+65 9123 4567" />
        </Field>
        <Field label="Address">
          <input className="input" autoComplete="off" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Blk 123 Ang Mo Kio Ave 6, #12-34" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Units">
            <select className="input" value={units} onChange={(e) => setUnits(e.target.value)}>
              {UNIT_OPTIONS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </Field>
          <fieldset>
            <legend className="label">Service contract</legend>
            <div className="flex h-[34px] items-center gap-4 text-sm">
              <label className="inline-flex items-center gap-1.5">
                <input type="radio" name="contract" checked={contract} onChange={() => setContract(true)} className="accent-accent" /> Yes
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="radio" name="contract" checked={!contract} onChange={() => setContract(false)} className="accent-accent" /> No
              </label>
            </div>
          </fieldset>
        </div>
        {contract && (
          <Field label="Renewal date">
            <input type="date" className="input num" value={renewal} onChange={(e) => setRenewal(e.target.value)} />
          </Field>
        )}
        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input type="checkbox" checked={thenJob} onChange={(e) => setThenJob(e.target.checked)} className="size-4 accent-accent" />
          Add a job for this client next
        </label>
        {err && (
          <p role="alert" className="text-sm text-red-700">
            {err}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            Add client
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function AddJobForm({ prefill, onClose }: { prefill: JobPrefill; onClose: () => void }) {
  const s = useStore();
  const { openJob } = useDrawers();
  const clients = [...s.snap.clients].sort((a, b) => a.name.localeCompare(b.name));
  const [clientId, setClientId] = useState(prefill.clientId ?? "");
  const initialService = SERVICES.find((x) => x.label === s.client(prefill.clientId)?.units)?.label ?? "2 x split";
  const [service, setService] = useState(initialService);
  const [price, setPrice] = useState(serviceFor(initialService)!.price);
  const [duration, setDuration] = useState(serviceFor(initialService)!.durationMins);
  const [date, setDate] = useState(prefill.date ?? s.today);
  const [start, setStart] = useState(prefill.start ?? "");
  const [techId, setTechId] = useState(prefill.techId ?? "");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState("");

  const clash = (tid: string) => {
    const t = s.tech(tid);
    if (!t || !date) return "";
    if (t.leave.includes(date)) return " (on leave)";
    if (!start) return "";
    const a = toMins(start);
    const b = a + duration;
    const busy = s.snap.jobs.some((j) => j.techId === tid && j.date === date && j.start && toMins(j.start) < b && toMins(j.start) + j.durationMins > a);
    return busy ? " (busy then)" : " (free)";
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      setErr("Please choose a client.");
      return;
    }
    const scheduled = Boolean(date && start && techId);
    const j = s.addJob({
      clientId,
      service,
      price,
      durationMins: duration,
      date: date || undefined,
      start: start || undefined,
      techId: techId || undefined,
      status: scheduled ? "Booked" : "New",
      notes: notes || undefined,
      lastService: s.snap.jobs.filter((x) => x.clientId === clientId && x.date && x.date < (date || "9999")).map((x) => x.date!).sort().pop(),
    });
    onClose();
    openJob(j.id);
  };

  return (
    <Modal open onClose={onClose} title="Add job">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Client">
          <select className="input" value={clientId} onChange={(e) => setClientId(e.target.value)} autoFocus={!prefill.clientId}>
            <option value="">Choose a client</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.address.split(",")[0]}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Unit and service">
            <select
              className="input"
              value={service}
              onChange={(e) => {
                const sv = serviceFor(e.target.value)!;
                setService(sv.label);
                setPrice(sv.price);
                setDuration(sv.durationMins);
              }}
            >
              {SERVICES.map((x) => (
                <option key={x.label}>{x.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Price (S$)">
            <input className="input num" type="number" inputMode="numeric" min={0} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
          </Field>
          <Field label="Date">
            <input className="input num" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Start">
            <select className="input num" value={start} onChange={(e) => setStart(e.target.value)}>
              <option value="">Not set yet</option>
              {TIME_OPTIONS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="Technician">
            <select className="input" value={techId} onChange={(e) => setTechId(e.target.value)}>
              <option value="">Assign later</option>
              {s.snap.technicians.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {clash(t.id)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Length">
            <select className="input num" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {[...new Set([...DURATION_OPTIONS, duration])].sort((a, b) => a - b).map((d) => (
                <option key={d} value={d}>
                  {fmtDuration(d)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Notes">
          <textarea className="input min-h-16" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What the customer said, access, parking" />
        </Field>
        <p className="text-xs text-stone-500">Saving adds a row to the Jobs sheet. With a date, time and technician it also books the calendar event.</p>
        {err && (
          <p role="alert" className="text-sm text-red-700">
            {err}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            Add job
          </Button>
        </div>
      </form>
    </Modal>
  );
}
