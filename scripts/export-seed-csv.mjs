// Writes the demo data as CSV files, one per Google Sheet tab, into sheet-template/.
// Import them into a new Google Sheet (File > Import > Insert new sheet) to try Google mode.
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";

const out = await build({
  entryPoints: [new URL("../src/data/seed.ts", import.meta.url).pathname],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString("base64")}`);
const esc = (v) => {
  const s = v === undefined || v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (header, rows) => [header, ...rows].map((r) => r.map(esc).join(",")).join("\n") + "\n";
const dir = new URL("../sheet-template/", import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
writeFileSync(
  `${dir}Clients.csv`,
  csv(
    ["client_id", "name", "phone", "address", "units", "contract", "renewal_date", "created_at", "notes"],
    mod.seedClients.map((c) => [c.id, c.name, c.phone, c.address, c.units, c.contract ? "yes" : "no", c.renewalDate, c.createdAt, c.notes]),
  ),
);
writeFileSync(
  `${dir}Jobs.csv`,
  csv(
    ["job_id", "client_id", "date", "start", "duration_mins", "technician_id", "service", "price", "status", "last_service", "next_visit", "notes", "invoice_no", "invoice_sent_at", "paid_at", "calendar_event_id"],
    mod.seedJobs.map((j) => [j.id, j.clientId, j.date, j.start, j.durationMins, j.techId, j.service, j.price, j.status, j.lastService, j.nextVisit, j.notes, j.invoiceNo, j.invoiceSentAt, j.paidAt, ""]),
  ),
);
writeFileSync(
  `${dir}Technicians.csv`,
  csv(
    ["technician_id", "name", "phone", "calendar_id", "colour", "leave_dates"],
    mod.seedTechnicians.map((t) => [t.id, t.name, t.phone, "", t.colour, t.leave.join(", ")]),
  ),
);
console.log("Wrote sheet-template/Clients.csv, Jobs.csv and Technicians.csv");
