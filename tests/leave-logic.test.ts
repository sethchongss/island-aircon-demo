import { describe, expect, it } from "vitest";
import { isOnLeave, leaveOnDay, nextLeaveId } from "../src/lib/leave";
import { availabilityFromJobs } from "../src/data/adapter";
import type { Snapshot, Technician } from "../src/data/types";

const tech = (id: string, name: string, leave: string[] = []): Technician => ({ id, name, phone: "", colour: "#fff", leave });

function snap(over: Partial<Snapshot> = {}): Snapshot {
  return {
    clients: [],
    jobs: [],
    technicians: [tech("T1", "Raju"), tech("T2", "Hafiz"), tech("T3", "Daniel"), tech("T4", "Wei Jie")],
    leaves: [
      { id: "LV-001", techId: "T3", fromDate: "2026-12-18", toDate: "2026-12-19", type: "annual", status: "active" },
      { id: "LV-002", techId: "T4", fromDate: "2026-12-08", toDate: "2026-12-08", type: "MC", status: "active" },
    ],
    ...over,
  };
}

describe("isOnLeave", () => {
  it("uses Leave rows, inclusive from and to", () => {
    expect(isOnLeave(snap(), "T3", "2026-12-17")).toBe(false);
    expect(isOnLeave(snap(), "T3", "2026-12-18")).toBe(true);
    expect(isOnLeave(snap(), "T3", "2026-12-19")).toBe(true);
    expect(isOnLeave(snap(), "T3", "2026-12-20")).toBe(false);
  });
  it("ignores cancelled Leave rows", () => {
    const s = snap();
    s.leaves[1].status = "cancelled";
    expect(isOnLeave(s, "T4", "2026-12-08")).toBe(false);
  });
  it("still reads old leave_dates values", () => {
    const s = snap({ technicians: [tech("T1", "Raju", ["2026-12-08"])] });
    expect(isOnLeave(s, "T1", "2026-12-08")).toBe(true);
  });
  it("counts calendar-only leave, and counts the same leave once when it is in both places", () => {
    const s = snap({ calendarLeave: [{ techId: "T2", date: "2026-12-08" }, { techId: "T4", date: "2026-12-08" }] });
    expect(isOnLeave(s, "T2", "2026-12-08")).toBe(true);
    expect(isOnLeave(s, "T4", "2026-12-08")).toBe(true);
    const av = availabilityFromJobs("2026-12-08", s);
    expect(av.filter((a) => a.onLeave).map((a) => a.techId).sort()).toEqual(["T2", "T4"]);
  });
  it("leaveOnDay and nextLeaveId", () => {
    expect(leaveOnDay(snap(), "T3", "2026-12-19").map((l) => l.id)).toEqual(["LV-001"]);
    expect(nextLeaveId(snap().leaves)).toBe("LV-003");
  });
});
