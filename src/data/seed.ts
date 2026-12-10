import { addMonths, addDays } from "../lib/dates";
import { serviceFor, type Approval, type Client, type Job, type JobStatus, type Leave, type Technician } from "./types";

export const DEMO_TODAY = "2026-12-08";

export const seedTechnicians: Technician[] = [
  { id: "T1", name: "Raju", phone: "+65 9123 4501", colour: "#DCE7FB", leave: [] },
  { id: "T2", name: "Hafiz", phone: "+65 9123 4502", colour: "#E9E1F7", leave: [] },
  { id: "T3", name: "Daniel", phone: "+65 9123 4503", colour: "#FBE8D6", leave: [] },
  { id: "T4", name: "Wei Jie", phone: "+65 9123 4504", colour: "#DDF0DA", leave: [] },
];

// Leave tab: one row per leave. Daniel has two days of annual leave; Wei Jie is on MC today.
export const seedLeaves: Leave[] = [
  { id: "LV-001", techId: "T3", fromDate: "2026-12-18", toDate: "2026-12-19", type: "annual", status: "active" },
  { id: "LV-002", techId: "T4", fromDate: "2026-12-08", toDate: "2026-12-08", type: "MC", status: "active" },
];

// [name, address, units, renewal date (contract) or "" (no contract)]
const C: [string, string, string, string][] = [
  ["Mrs Lim", "Blk 123 Ang Mo Kio Ave 6, #12-34, Singapore 560123", "2 x split", "2027-01-20"],
  ["Ms Liew", "Blk 120 Kim Tian Rd, #07-08, Singapore 160120", "3 x split", ""],
  ["Mr Foo", "Blk 432 Sembawang Dr, #06-44, Singapore 750432", "2 x split", "2026-12-30"],
  ["Mdm Pang", "Blk 476 Tampines St 44, #07-26, Singapore 520476", "2 x split", "2027-01-05"],
  ["Mr Kumar", "Blk 312 Ang Mo Kio Ave 3, #10-11, Singapore 560312", "3 x split", "2027-06-04"],
  ["Ms Teo", "Blk 60 Strathmore Ave, #08-50, Singapore 140060", "1 x split", ""],
  ["Mr Seah", "Blk 199 Punggol Field, #12-38, Singapore 820199", "2 x split", "2027-01-28"],
  ["Mdm Lau", "Blk 105 Aljunied Cres, #03-17, Singapore 380105", "2 x split", ""],
  ["Mr Sim", "Blk 539 Bedok North St 3, #10-27, Singapore 460539", "2 x split", "2027-02-01"],
  ["Mdm Yap", "Blk 74 Lengkok Bahru, #05-36, Singapore 150074", "2 x split", ""],
  ["Ms Aziz", "Blk 27 Telok Blangah Way, #09-02, Singapore 100027", "2 x split", "2027-01-12"],
  ["Mr Quek", "Blk 615 Jurong East St 64, #11-29, Singapore 600615", "3 x split", ""],
  ["Mdm Soh", "Blk 46 Upper Boon Keng Rd, #04-15, Singapore 380046", "2 x split", "2026-12-21"],
  ["Mr Gan", "Blk 278 Compassvale Bow, #13-61, Singapore 540278", "1 x split", ""],
  ["Mr Ong", "18 Jalan Kembangan, Singapore 419122", "3 x split", "2027-03-15"],
  ["Mdm Rahimah", "Blk 851 Woodlands St 83, #08-12, Singapore 730851", "1 x window", ""],
  ["Mr Chua", "Blk 22 Toa Payoh Lor 7, #06-210, Singapore 310022", "2 x split", "2027-03-10"],
  ["Ms Ng", "Blk 158 Bishan St 13, #15-405, Singapore 570158", "3 x split", "2027-02-15"],
  ["Mr Lee", "35 Siglap Hill, Singapore 456106", "3 x split", ""],
  ["Mdm Goh", "Blk 702 Yishun Ave 5, #04-1189, Singapore 760702", "2 x split", ""],
  ["Mr Ramesh", "Blk 640 Choa Chu Kang St 64, #09-31, Singapore 680640", "2 x split", "2027-01-30"],
  ["Ms Chan", "180 Depot Rd, #18-07, Singapore 109684", "3 x split", "2027-04-02"],
  ["Mr Koh", "Blk 216 Bedok North St 1, #07-145, Singapore 460216", "1 x split", ""],
  ["Mdm Siti", "Blk 15 Marsiling Lane, #11-03, Singapore 730015", "1 x window", ""],
  ["Mr Wong", "Blk 405 Pasir Ris Dr 6, #05-260, Singapore 510405", "2 x split", "2027-01-08"],
  ["Ms Tay", "12 Holland Grove Rd, Singapore 278797", "2 x split", ""],
  ["Mr Phua", "Blk 88 Dawson Rd, #22-10, Singapore 142088", "2 x split", ""],
  ["Mdm Ho", "Blk 531 Hougang Ave 6, #03-77, Singapore 530531", "2 x split", "2027-02-20"],
  ["Mr Yeo", "Blk 25 Sengkang West Way, #10-18, Singapore 790025", "2 x split", ""],
  ["Ms Low", "Blk 301 Serangoon Ave 2, #08-301, Singapore 550301", "1 x split", "2027-01-25"],
  ["Mr Ismail", "Blk 9 Joo Seng Rd, #02-15, Singapore 360009", "2 x split", ""],
  ["Mdm Toh", "Blk 117 Clementi St 13, #06-29, Singapore 120117", "3 x split", ""],
  ["Mr Heng", "Blk 812 Tampines Ave 4, #11-120, Singapore 520812", "2 x split", "2027-03-01"],
  ["Ms Fernandez", "6 Mount Sinai Rise, Singapore 276942", "3 x split", ""],
  ["Mr Chew", "Blk 48 Commonwealth Dr, #14-09, Singapore 140048", "1 x window", ""],
  ["Mdm Kwek", "Blk 260 Bukit Batok East Ave 4, #05-48, Singapore 650260", "2 x split", ""],
  ["Mr Bala", "Blk 10 Eunos Cres, #05-2771, Singapore 400010", "2 x split", ""],
];

export const seedClients: Client[] = C.map(([name, address, units, renewal], i) => ({
  id: `C${String(i + 1).padStart(3, "0")}`,
  name,
  phone: `+65 9123 4${String(510 + i).padStart(3, "0")}`,
  address,
  units,
  contract: renewal !== "",
  renewalDate: renewal || undefined,
  createdAt: addDays("2026-11-30", -((i * 13) % 300)),
}));

const cid = (name: string) => seedClients.find((c) => c.name === name)!.id;

// [client, date, start, technician, service, status]
const J: [string, string, string, string, string, JobStatus][] = [
  ["Mr Ong", "2026-12-01", "09:00", "T2", "3 x split", "Paid"],
  ["Ms Ng", "2026-12-01", "10:00", "T1", "3 x split", "Paid"],
  ["Mdm Goh", "2026-12-01", "13:00", "T3", "2 x split", "Paid"],
  ["Mr Chua", "2026-12-02", "09:30", "T4", "2 x split", "Paid"],
  ["Mdm Rahimah", "2026-12-02", "14:00", "T1", "1 x window", "Invoice sent"],
  ["Mdm Pang", "2026-12-03", "10:00", "T3", "2 x split", "Done"],
  ["Mr Lee", "2026-12-03", "14:00", "T2", "3 x split", "Paid"],
  ["Mr Kumar", "2026-12-04", "09:00", "T2", "3 x split", "Invoice sent"],
  ["Ms Teo", "2026-12-04", "11:00", "T1", "1 x split", "Done"],
  ["Mr Seah", "2026-12-04", "14:00", "T4", "2 x split", "Done"],
  ["Mdm Lau", "2026-12-04", "15:30", "T3", "2 x split", "Done"],
  ["Mr Ramesh", "2026-12-05", "10:00", "T1", "2 x split", "Invoice sent"],
  ["Ms Chan", "2026-12-05", "13:00", "T3", "3 x split", "Paid"],
  ["Mr Sim", "2026-12-07", "09:00", "T4", "2 x split, chemical wash", "Done"],
  ["Mr Koh", "2026-12-07", "11:00", "T1", "1 x split", "Invoice sent"],
  ["Mdm Yap", "2026-12-07", "14:00", "T3", "2 x split", "Done"],
  // Today, Tue 8 Dec 2026
  ["Mr Wong", "2026-12-08", "08:00", "T1", "2 x split", "Booked"],
  ["Mrs Lim", "2026-12-08", "10:00", "T1", "2 x split", "Booked"],
  ["Ms Liew", "2026-12-08", "13:00", "T1", "3 x split", "Booked"],
  ["Ms Low", "2026-12-08", "16:00", "T1", "1 x split", "Booked"],
  ["Mdm Ho", "2026-12-08", "09:00", "T2", "2 x split", "Booked"],
  ["Mr Foo", "2026-12-08", "15:30", "T2", "2 x split", "Booked"],
  ["Mr Ismail", "2026-12-08", "11:00", "T3", "2 x split", "Booked"],
  ["Ms Aziz", "2026-12-09", "09:30", "T1", "2 x split", "Booked"],
  ["Mr Phua", "2026-12-09", "10:00", "T3", "2 x split", "Booked"],
  ["Mdm Toh", "2026-12-09", "13:00", "T2", "3 x split", "Booked"],
  ["Mr Heng", "2026-12-10", "09:00", "T2", "2 x split", "Booked"],
  ["Mr Quek", "2026-12-10", "10:00", "T4", "3 x split", "Booked"],
  ["Mdm Siti", "2026-12-10", "15:00", "T1", "1 x window", "Booked"],
  ["Mdm Soh", "2026-12-11", "09:00", "T3", "2 x split", "Booked"],
  ["Ms Fernandez", "2026-12-11", "13:30", "T4", "3 x split", "Booked"],
  ["Mr Gan", "2026-12-12", "10:00", "T2", "1 x split", "Booked"],
  ["Mr Yeo", "2026-12-12", "11:00", "T1", "2 x split", "Booked"],
  ["Mr Chew", "2026-12-14", "10:00", "T3", "1 x window", "Booked"],
  ["Ms Tay", "2026-12-14", "13:00", "T4", "2 x split, chemical wash", "Booked"],
  // New enquiries, not yet scheduled
  ["Mdm Kwek", "", "", "", "2 x split", "New"],
  ["Mr Bala", "", "", "", "2 x split", "New"],
];

let invoiceSeq = 41;
export const seedJobs: Job[] = J.map(([name, date, start, techId, service, status], i) => {
  const s = serviceFor(service)!;
  const job: Job = {
    id: `IA-${1001 + i}`,
    clientId: cid(name),
    date: date || undefined,
    start: start || undefined,
    techId: techId || undefined,
    durationMins: s.durationMins,
    service,
    price: s.price,
    status,
    lastService: date ? addDays(addMonths(date, -6), (i % 7) - 3) : undefined,
  };
  if (date && ["Done", "Invoice sent", "Paid"].includes(status)) job.nextVisit = addMonths(date, 6);
  if (status === "Invoice sent" || status === "Paid") {
    job.invoiceNo = `INV-2612-${String(invoiceSeq++).padStart(3, "0")}`;
    job.invoiceSentAt = addDays(date, 1);
  }
  if (status === "Paid") job.paidAt = addDays(date, 3);
  if (name === "Mrs Lim") job.notes = "Bedroom unit dripping water. Customer asked for the morning.";
  if (name === "Mr Foo") job.notes = "Access through side gate. Call on arrival.";
  return job;
});

const jid = (name: string) => seedJobs.find((j) => j.clientId === cid(name))!.id;

export const seedApprovals: Approval[] = [
  {
    id: "A1",
    kind: "reply",
    jobId: jid("Mdm Kwek"),
    clientId: cid("Mdm Kwek"),
    to: "Mdm Kwek, WhatsApp",
    title: "Reply to a new enquiry",
    body:
      "Hi Mdm Kwek, thanks for your message. We can service your 2 split units for S$160.\n\nWe have two slots free: Wednesday 9 December at 15:30, or Thursday 10 December at 13:00. Which suits you better?\n\nIsland Aircon",
    status: "waiting",
    createdAt: "2026-12-08T08:42:00+08:00",
  },
  {
    id: "A2",
    kind: "reply",
    jobId: jid("Mrs Lim"),
    clientId: cid("Mrs Lim"),
    to: "Mrs Lim, WhatsApp",
    title: "Booking confirmation",
    body:
      "Hi Mrs Lim, your servicing for 2 split units is confirmed for today, Tuesday 8 December, 10:00 to 11:30. Raju will be with you. The price is S$160.\n\nReply here if you need to change the time. Thank you!\n\nIsland Aircon",
    status: "waiting",
    createdAt: "2026-12-08T07:55:00+08:00",
  },
  {
    id: "A3",
    kind: "report",
    jobId: jid("Mdm Yap"),
    clientId: cid("Mdm Yap"),
    to: "Mdm Yap, email",
    title: "Service report",
    body:
      "Service report, Mon 7 Dec 2026\nCustomer: Mdm Yap, Blk 74 Lengkok Bahru, #05-36\nUnits: 2 x split\nTechnician: Daniel\n\nWork done: filters washed, coils and blower cleaned, drain pipes flushed.\nFindings: bedroom unit drain pipe was partly blocked and has been cleared. Both units cooling normally.\nNext service due: 7 Jun 2027.",
    status: "waiting",
    createdAt: "2026-12-07T17:10:00+08:00",
  },
  {
    id: "A4",
    kind: "invoice",
    jobId: jid("Mr Seah"),
    clientId: cid("Mr Seah"),
    to: "Mr Seah, WhatsApp and email",
    title: "Invoice",
    body:
      "Invoice for aircon servicing, Fri 4 Dec 2026\nCustomer: Mr Seah, Blk 199 Punggol Field, #12-38\n\n2 x split servicing: S$160\nTotal due: S$160\n\nPay by PayNow to UEN 2026XXXXXX (demo) within 14 days. Thank you!",
    status: "waiting",
    createdAt: "2026-12-07T09:30:00+08:00",
  },
  {
    id: "A5",
    kind: "invoice",
    jobId: jid("Mdm Lau"),
    clientId: cid("Mdm Lau"),
    to: "Mdm Lau, WhatsApp",
    title: "Invoice",
    body:
      "Invoice for aircon servicing, Fri 4 Dec 2026\nCustomer: Mdm Lau, Blk 105 Aljunied Cres, #03-17\n\n2 x split servicing: S$160\nTotal due: S$160\n\nPay by PayNow to UEN 2026XXXXXX (demo) within 14 days. Thank you!",
    status: "waiting",
    createdAt: "2026-12-07T09:32:00+08:00",
  },
];
