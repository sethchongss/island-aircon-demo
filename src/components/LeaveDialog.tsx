import { useState, type FormEvent } from "react";
import { useStore } from "../data/store";
import { LEAVE_TYPES, type LeaveType } from "../data/types";
import { fmtDay } from "../lib/dates";
import { Button, Field, Modal } from "./ui";

const TYPE_LABEL: Record<LeaveType, string> = { annual: "Annual leave", MC: "MC (sick leave)", off: "Off" };

/** Mark a technician on leave for one day or a range. Writes a Leave row and an all-day calendar event. */
export function LeaveDialog({ techId, onClose }: { techId: string; onClose: () => void }) {
  const s = useStore();
  const t = s.tech(techId);
  const [from, setFrom] = useState(s.today);
  const [to, setTo] = useState(s.today);
  const [type, setType] = useState<LeaveType>("annual");
  const [notes, setNotes] = useState("");
  const jobsOnLeave = s.snap.jobs.filter((j) => j.techId === techId && j.date && j.date >= from && j.date <= (to >= from ? to : from));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!from) return;
    s.addLeave(techId, from, to || from, type, notes);
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={`Mark ${t?.name ?? "technician"} on leave`}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <input type="date" className="input num" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To (same day for one day)">
            <input type="date" className="input num" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <fieldset>
          <legend className="label">Type</legend>
          <div className="flex flex-wrap gap-4 text-sm">
            {LEAVE_TYPES.map((x) => (
              <label key={x} className="inline-flex items-center gap-1.5">
                <input type="radio" name="leave-type" checked={type === x} onChange={() => setType(x)} className="accent-accent" /> {TYPE_LABEL[x]}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Notes (optional)">
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. family trip" />
        </Field>
        {jobsOnLeave.length > 0 && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
            {t?.name} has {jobsOnLeave.length} {jobsOnLeave.length === 1 ? "job" : "jobs"} booked in these dates. Move them to someone else on the Schedule.
          </p>
        )}
        <p className="text-xs text-stone-500">
          Saves a row in the Leave tab and an all-day "{type === "MC" ? "MC" : type === "off" ? "Off" : "Leave"}" event on {t?.name}'s calendar.
          {from && to && from !== to ? ` ${fmtDay(from)} to ${fmtDay(to)}.` : ""}
        </p>
        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            Save leave
          </Button>
        </div>
      </form>
    </Modal>
  );
}
