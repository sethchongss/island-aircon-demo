// Smoke test and screenshots. Run `npm run build && npx vite preview --port 4173` first.
// Usage: node scripts/screenshots.mjs [baseUrl]
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:4173";
const OUT = new URL("../screenshots-review/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const exe = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => existsSync(p));
const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ["--lang=en-GB"] });
const checks = [];
const check = (name, ok, detail = "") => {
  checks.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "en-GB", timezoneId: "Asia/Singapore" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const shot = (name) => page.screenshot({ path: `${OUT}${name}.png` });
const go = async (path) => {
  await page.goto(BASE + path);
  await page.waitForSelector("main#main");
  await page.waitForTimeout(250);
};

// Fresh demo data
await go("/");
await page.evaluate(() => localStorage.clear());
await go("/");
check("Today shows Tue 8 Dec 2026", (await page.textContent("main")).includes("Tue 8 Dec 2026"));
check("Wei Jie on leave today", (await page.textContent("main")).includes("On leave"));
await shot("01-today-desktop");
const freshLabels = await page.locator("article[aria-label]").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
const wantLabels = { Raju: "Has free time", Hafiz: "Mostly free", Daniel: "Mostly free", "Wei Jie": "On leave" };
const labelMiss = Object.entries(wantLabels).filter(([n, l]) => !freshLabels.includes(`${n}: ${l}`)).map(([n]) => n);
check("Today status labels match the free gaps", labelMiss.length === 0, freshLabels.join(" | "));


// Schedule: day view, drag Mrs Lim from Raju 10:00 to Hafiz around 12:00
await go("/schedule");
await page.getByRole("tab", { name: "week" }).click();
await page.waitForTimeout(200);
await shot("02-schedule-week-desktop");
await page.getByRole("tab", { name: "day" }).click();
await page.waitForTimeout(200);
await shot("03-schedule-day-desktop");
const card = page.locator('[data-job="IA-1018"]');
const lane = page.locator('[data-lane="2026-12-08|T2"]');
const cb = await card.boundingBox();
const lb = await lane.boundingBox();
const grabY = cb.y + 10;
const targetTop = lb.y + 4 * 56; // 12:00 is 4 hours below 8:00
await page.mouse.move(cb.x + cb.width / 2, grabY);
await page.mouse.down();
for (let i = 1; i <= 12; i++) {
  await page.mouse.move(cb.x + cb.width / 2 + ((lb.x + lb.width / 2 - (cb.x + cb.width / 2)) * i) / 12, grabY + ((targetTop + 10 - grabY) * i) / 12);
  await page.waitForTimeout(16);
}
await shot("04-schedule-dragging");
await page.mouse.up();
await page.waitForTimeout(300);
await shot("05-schedule-after-drag");

// Resize Ms Liew (IA-1019) by dragging the bottom edge down 30 minutes
const liew = page.locator('[data-job="IA-1019"]');
await liew.hover();
const rb = await liew.boundingBox();
await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height - 3);
await page.mouse.down();
await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height - 3 + 28, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(200);

await go("/jobs");
await page.selectOption('select[aria-label="Period"]', "today");
const limRow = page.locator("tr", { hasText: "Mrs Lim" });
const limText = await limRow.textContent();
check("Drag updated Job tracker (Mrs Lim now Hafiz, 12:00)", limText.includes("Hafiz") && limText.includes("12:00"), limText.replace(/\s+/g, " ").slice(0, 120));
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("island-aircon-demo:data:v1")).jobs.find((j) => j.id === "IA-1019").durationMins);
check("Resize changed Ms Liew to 150 min", stored === 150, `durationMins=${stored}`);
await page.selectOption('select[aria-label="Period"]', "month");
await page.waitForTimeout(150);
await shot("06-job-tracker-desktop");
await page.locator("tr", { hasText: "Mrs Lim" }).locator("td").first().click();
await page.waitForSelector('[role="dialog"]');
await page.waitForTimeout(250);
await shot("07-job-drawer-desktop");
await go("/jobs/IA-1018");
await shot("08-job-full-page-desktop");

// Add a client, then a job for them
await go("/clients");
await shot("09-clients-desktop");
await page.getByRole("button", { name: "Add client" }).first().click();
await page.getByLabel("Name").fill("Mdm Rosnah");
await page.getByLabel("Phone").fill("+65 9123 4599");
await page.getByLabel("Address").fill("Blk 301 Tampines St 33, #09-120, Singapore 520301");
await page.getByLabel("Units").selectOption("3 x split");
await page.getByRole("radio", { name: "Yes" }).check();
await page.getByLabel("Renewal date").fill("2027-01-15");
await shot("10-add-client-form");
await page.getByRole("dialog").getByRole("button", { name: "Add client" }).click();
// Add job form opens next
await page.waitForSelector('[role="dialog"][aria-label="Add job"]');
const jobDlg = page.getByRole("dialog", { name: "Add job" });
await jobDlg.getByLabel("Start").selectOption("14:00");
const danielRow = jobDlg.getByRole("radio", { name: /^Daniel/ });
check("'Choose who goes' says whether Daniel is free at 14:00", (await danielRow.textContent()).includes("Free at 14:00"), (await danielRow.textContent()).trim());
await danielRow.click();
await shot("11-add-job-form");
await jobDlg.getByRole("button", { name: "Add job" }).click();
await page.waitForTimeout(300);
await go("/clients");
check("New client in Clients list", (await page.textContent("main")).includes("Mdm Rosnah"));
await go("/");
check("New job on Today", (await page.textContent("main")).includes("Mdm Rosnah"));
check("Renewal counted on Today", (await page.textContent("main")).includes("Renewals due in 60 days"));
await go("/jobs");
check("New job in Job tracker", (await page.textContent("main")).includes("Mdm Rosnah"));
await go("/schedule");
await page.getByRole("tab", { name: "day" }).click();
check("New job on Schedule", (await page.locator('[data-lane="2026-12-08|T3"]').textContent()).includes("Mdm Rosnah"));
await page.locator("[data-job]", { hasText: "Mdm Rosnah" }).click();
await page.waitForTimeout(250);
await go("/clients/C038");
await shot("12-client-full-page-desktop");
await go("/clients?client=C038");
await page.waitForTimeout(250);
await shot("13-client-drawer-desktop");

// Invoices: mark one paid
await go("/invoices");
await shot("14-invoices-desktop");
await page.getByRole("button", { name: "Mark paid" }).first().click();
await page.waitForTimeout(200);
// Approvals: approve the Mr Seah invoice
await go("/approvals");
await shot("15-approvals-desktop");
await page.locator("article", { hasText: "Mr Seah" }).getByRole("button", { name: "Approve" }).click();
await page.waitForTimeout(200);
await go("/jobs?job=IA-1010");
check("Approving invoice set Mr Seah to Invoice sent", (await page.locator('[role="dialog"] select[aria-label="Status"]').inputValue()) === "Invoice sent");

await go("/my-jobs");
await page.locator('input[type="file"]').first().setInputFiles(new URL("../public/favicon.svg", import.meta.url).pathname);
await page.waitForTimeout(500);
const nPhotos = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("island-aircon-demo:local:v1")).photos).flat().length);
check("Photo upload stored locally", nPhotos === 1, `photos=${nPhotos}`);
await page.getByRole("button", { name: "Mark job done" }).first().click();
await page.waitForTimeout(200);
await shot("16-my-jobs-desktop");
await go("/approvals");
check("Marking done creates a service report draft", (await page.locator("article", { hasText: "Mr Wong" }).count()) > 0);

// Banned words check across screens
const extra = (process.env.EXTRA_BANNED_WORDS ?? "").split(",").map((w) => w.trim()).filter(Boolean);
const banned = new RegExp(`\\b(${["AI", "bot", "bots", "assistant", "artificial intelligence", ...extra].join("|")})\\b|\u2014`);
let bannedHit = "";
for (const p of ["/", "/schedule", "/jobs", "/clients", "/invoices", "/approvals", "/my-jobs", "/jobs/IA-1018", "/clients/C001"]) {
  await go(p);
  const t = await page.evaluate(() => document.body.innerText);
  const m = t.match(banned);
  if (m) bannedHit += `${p}: "${m[0]}" `;
}
check("No banned wording and no em dashes", !bannedHit, bannedHit);

// Phone
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "en-GB", timezoneId: "Asia/Singapore" });
const m = await phone.newPage();
m.on("pageerror", (e) => errors.push(String(e)));
const mgo = async (path) => {
  await m.goto(BASE + path);
  await m.waitForSelector("main#main");
  await m.waitForTimeout(300);
};
await mgo("/");
await m.evaluate(() => localStorage.clear());
await mgo("/");
await m.screenshot({ path: `${OUT}20-today-phone.png`, fullPage: true });
await mgo("/schedule");
await m.screenshot({ path: `${OUT}21-schedule-phone.png` });
const overflow = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
check("Schedule fits phone width (no page-level sideways scroll)", !overflow);
await mgo("/my-jobs");
await m.screenshot({ path: `${OUT}22-my-jobs-phone.png`, fullPage: true });
await mgo("/jobs");
await m.screenshot({ path: `${OUT}23-job-tracker-phone.png` });
await m.getByRole("button", { name: "Open menu" }).click();
await m.waitForTimeout(200);
await m.screenshot({ path: `${OUT}24-menu-phone.png` });
let phoneOverflow = "";
for (const p of ["/", "/jobs", "/clients", "/invoices", "/approvals", "/my-jobs"]) {
  await mgo(p);
  if (await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) phoneOverflow += p + " ";
}
check("No page-level sideways scroll at 390px", !phoneOverflow, phoneOverflow);

// Schedule: Book a waiting job from the tray
await go("/schedule");
await page.locator('button[aria-label^="Book Mdm Kwek"]').click();
await page.waitForSelector('[role="dialog"]');
const bookDlg = page.getByRole("dialog", { name: "Book Mdm Kwek" });
await bookDlg.getByLabel("Start").selectOption("16:30");
await bookDlg.getByRole("radio", { name: /^Daniel/ }).click();
await bookDlg.getByRole("button", { name: "Book job" }).click();
await page.waitForTimeout(300);
const kwek = await page.evaluate(() => JSON.parse(localStorage.getItem("island-aircon-demo:data:v1")).jobs.find((j) => j.id === "IA-1036"));
const kwekCount = await page.evaluate(() => JSON.parse(localStorage.getItem("island-aircon-demo:data:v1")).jobs.filter((j) => j.clientId === "C036").length);
check("Booking a waiting job updates that job (no duplicate)", kwek.start === "16:30" && kwek.techId === "T3" && kwek.status === "Booked" && kwekCount === 1, JSON.stringify({ start: kwek.start, tech: kwek.techId, status: kwek.status, jobs: kwekCount }));

// Today: the team cards, and booking from a free row
await go("/");
const cards = await page.locator('article[aria-label]').allTextContents();
const labels = await page.locator('article[aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
check("Today has one card per technician with a plain status", labels.length === 4 && labels.some((l) => l.includes("On leave")) && labels.filter((l) => /free/i.test(l)).length === 3, labels.join(" | "));
check("Today says in one sentence who has free time", (await page.textContent("main")).includes("3 technicians have free time today: Raju, Hafiz and Daniel"));
void cards;
const hafizFree = page.locator('article[aria-label^="Hafiz"] li button', { hasText: "Free" }).first();
await hafizFree.click();
await page.waitForSelector('[role="dialog"][aria-label="Add job"]');
const addDlg = page.getByRole("dialog", { name: "Add job" });
const preStart = await addDlg.getByLabel("Start").inputValue();
const hafizPicked = await addDlg.getByRole("radio", { name: /^Hafiz/ }).getAttribute("aria-checked");
check("Clicking a free row opens Add job with that time and technician", preStart === "08:00" && hafizPicked === "true", `start=${preStart}, Hafiz selected=${hafizPicked}`);
await page.keyboard.press("Escape");

// Leave: mark a technician on leave (one day and a range) and mark them working again (demo mode)
await page.evaluate(() => localStorage.clear());
await go("/");
const savedLeaves = async () => page.evaluate(() => JSON.parse(localStorage.getItem("island-aircon-demo:data:v1") ?? "{}").leaves ?? []);
const danielCard = page.locator('article[aria-label^="Daniel:"]');
await danielCard.getByRole("button", { name: "Mark on leave" }).click();
const leaveDlg = page.getByRole("dialog");
await leaveDlg.getByRole("radio", { name: "MC (sick leave)" }).check();
await shot("29-leave-dialog-desktop");
await leaveDlg.getByRole("button", { name: "Save leave" }).click();
await page.waitForTimeout(300);
let lv = await savedLeaves();
const danielMarked = (await danielCard.getAttribute("aria-label")).includes("On leave");
check("Mark on leave saves a Leave row for today", lv.some((l) => l.techId === "T3" && l.fromDate === "2026-12-08" && l.toDate === "2026-12-08" && l.type === "MC" && l.status === "active") && danielMarked, JSON.stringify(lv.filter((l) => l.techId === "T3")));
await shot("30-today-daniel-on-leave");
await danielCard.getByRole("button", { name: "Mark as working" }).click();
await page.waitForTimeout(300);
lv = await savedLeaves();
const danielBack = !(await danielCard.getAttribute("aria-label")).includes("On leave");
check("Mark as working cancels the Leave row", lv.filter((l) => l.techId === "T3" && l.fromDate === "2026-12-08").every((l) => l.status === "cancelled") && danielBack);

// Multi-day leave for Hafiz, then check the Schedule week view shows it
const hafizCard = page.locator('article[aria-label^="Hafiz:"]');
await hafizCard.getByRole("button", { name: "Mark on leave" }).click();
await page.getByRole("dialog").getByLabel("To (same day for one day)").fill("2026-12-09");
await page.getByRole("dialog").getByRole("button", { name: "Save leave" }).click();
await page.waitForTimeout(300);
await go("/schedule");
const leaveLanes = await page.locator('[data-on-leave="true"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-lane")));
await shot("31-schedule-week-leave");
check(
  "Schedule week shades Hafiz on leave on both days (8 and 9 Dec)",
  leaveLanes.includes("2026-12-08|T2") && leaveLanes.includes("2026-12-09|T2"),
  leaveLanes.join(", "),
);
await go("/");
await page.locator('article[aria-label^="Hafiz:"]').getByRole("button", { name: "Mark as working" }).click();
await page.waitForTimeout(300);
lv = await savedLeaves();
check("Multi-day leave is cancelled as a whole", lv.some((l) => l.techId === "T2" && l.fromDate === "2026-12-08" && l.toDate === "2026-12-09" && l.status === "cancelled"));

check("No console or page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
const failed = checks.filter((c) => !c.ok).length;
console.log(`\n${checks.length - failed}/${checks.length} checks passed. Screenshots in ${OUT}`);
process.exit(failed ? 1 : 0);
