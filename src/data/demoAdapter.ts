import { availabilityFromJobs, type DataAdapter } from "./adapter";
import { seedClients, seedJobs, seedLeaves, seedTechnicians } from "./seed";
import type { Client, Job, Leave, Snapshot, Technician } from "./types";

const KEY = "island-aircon-demo:data:v1";

function seed(): Snapshot {
  return structuredClone({ clients: seedClients, jobs: seedJobs, technicians: seedTechnicians, leaves: seedLeaves });
}

export class DemoAdapter implements DataAdapter {
  readonly mode = "demo" as const;
  private snap: Snapshot = seed();

  async load(): Promise<Snapshot> {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        this.snap = JSON.parse(raw);
        // Saved before the Leave tab existed: bring across any leave kept on the technicians.
        if (!this.snap.leaves) {
          this.snap.leaves = [];
          for (const t of this.snap.technicians) {
            for (const d of t.leave ?? []) {
              this.snap.leaves.push({ id: nextDemoLeaveId(this.snap.leaves), techId: t.id, fromDate: d, toDate: d, type: "annual", status: "active" });
            }
            t.leave = [];
          }
          this.save();
        }
      }
      else this.save();
    } catch {
      this.snap = seed();
    }
    return structuredClone(this.snap);
  }
  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.snap));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }
  async addClient(client: Client) {
    this.snap.clients.push(client);
    this.save();
  }
  async updateClient(client: Client) {
    this.snap.clients = this.snap.clients.map((c) => (c.id === client.id ? client : c));
    this.save();
  }
  async addJob(job: Job) {
    // In demo mode the job itself stands in for both the Sheet row and the calendar event.
    this.snap.jobs.push(job);
    this.save();
  }
  async updateJob(job: Job) {
    this.snap.jobs = this.snap.jobs.map((j) => (j.id === job.id ? job : j));
    this.save();
  }
  async addLeave(leave: Leave) {
    this.snap.leaves = [...(this.snap.leaves ?? []), leave];
    this.save();
  }
  async removeLeaveDay(techId: string, date: string) {
    this.snap.leaves = (this.snap.leaves ?? []).map((l) =>
      l.techId === techId && l.status !== "cancelled" && l.fromDate <= date && date <= l.toDate ? { ...l, status: "cancelled" } : l,
    );
    this.save();
  }
  async updateTechnician(tech: Technician) {
    this.snap.technicians = this.snap.technicians.map((t) => (t.id === tech.id ? tech : t));
    this.save();
  }
  async availability(date: string, snapshot: Snapshot) {
    return availabilityFromJobs(date, snapshot);
  }
  async reset() {
    this.snap = seed();
    this.save();
    return structuredClone(this.snap);
  }
}

function nextDemoLeaveId(leaves: Leave[]) {
  const max = leaves.reduce((m, l) => Math.max(m, Number(l.id.replace(/\D/g, "")) || 0), 0);
  return `LV-${String(max + 1).padStart(3, "0")}`;
}
