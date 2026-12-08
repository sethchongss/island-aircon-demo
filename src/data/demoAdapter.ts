import { availabilityFromJobs, type DataAdapter } from "./adapter";
import { seedClients, seedJobs, seedTechnicians } from "./seed";
import type { Client, Job, Snapshot, Technician } from "./types";

const KEY = "island-aircon-demo:data:v1";

function seed(): Snapshot {
  return structuredClone({ clients: seedClients, jobs: seedJobs, technicians: seedTechnicians });
}

export class DemoAdapter implements DataAdapter {
  readonly mode = "demo" as const;
  private snap: Snapshot = seed();

  async load(): Promise<Snapshot> {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.snap = JSON.parse(raw);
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
