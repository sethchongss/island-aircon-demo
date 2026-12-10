import type { DataAdapter } from "./adapter";
import type { Client, DayAvailability, Job, Leave, Snapshot, Technician } from "./types";

/** Thin client for the Worker API in worker/index.ts. All Google calls happen in the Worker. */
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export class GoogleAdapter implements DataAdapter {
  readonly mode = "google" as const;
  load() {
    return api<Snapshot>("/data");
  }
  async addClient(client: Client) {
    await api("/clients", { method: "POST", body: JSON.stringify(client) });
  }
  async updateClient(client: Client) {
    await api(`/clients/${encodeURIComponent(client.id)}`, { method: "PUT", body: JSON.stringify(client) });
  }
  async addJob(job: Job) {
    await api("/jobs", { method: "POST", body: JSON.stringify(job) });
  }
  async updateJob(job: Job, previous: Job) {
    await api(`/jobs/${encodeURIComponent(job.id)}`, { method: "PUT", body: JSON.stringify({ job, previous }) });
  }
  async updateTechnician(tech: Technician) {
    await api(`/technicians/${encodeURIComponent(tech.id)}`, { method: "PUT", body: JSON.stringify(tech) });
  }
  async addLeave(leave: Leave) {
    await api("/leave", { method: "POST", body: JSON.stringify(leave) });
  }
  async removeLeaveDay(techId: string, date: string) {
    await api("/leave/cancel-day", { method: "POST", body: JSON.stringify({ techId, date }) });
  }
  availability(date: string): Promise<DayAvailability[]> {
    return api<DayAvailability[]>(`/availability?date=${date}`);
  }
}

export async function detectMode(): Promise<"demo" | "google"> {
  try {
    const res = await fetch("/api/config");
    if (!res.ok) return "demo";
    const cfg = (await res.json()) as { mode?: string };
    return cfg.mode === "google" ? "google" : "demo";
  } catch {
    return "demo";
  }
}
