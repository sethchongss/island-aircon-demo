# Island Aircon: jobs and team demo

A job and team management web app for a Singapore aircon servicing firm, built as a demo a prospect can open and click around in. It runs on Cloudflare Workers (static assets plus a small API), with the code kept here.

- **Demo mode** (the default) needs no setup at all. It loads sample data for the made-up firm "Island Aircon", keeps every change in the visitor's own browser (localStorage), and has a **Reset demo data** button. "Today" opens on Tue 8 Dec 2026 so the seeded day looks full; the date picker in the top bar changes it.
- **Google mode** switches on when the Google secrets are set. Google Sheets becomes the system of record (Clients, Jobs, Technicians and Leave tabs) and each technician has their own Google Calendar.

## Screens

| Screen | What it does |
| --- | --- |
| Today | One card per technician with a big plain status (Free all day, Free in the morning, Has free time, Fully booked, On leave) and the day listed in time order: one row per job, one dashed green row per free gap with a **+ Book** button. A sentence above the cards says who has free time. Below: today's jobs, invoices outstanding, renewals due in 60 days, recent changes |
| Schedule | Jobs waiting to be booked have a **Book** button that opens the booking form for that job. Day and week views, one column per technician, 8:00 to 19:00. Drag a job to change its time, day or technician; drag its bottom edge to change its length. Unbooked jobs sit in a tray and can be dragged in. Every change updates the job row and the calendar event |
| Job tracker | Sortable, filterable table: Date, Customer, Address, Unit, Technician, Last service, Price, Status, Next visit. Sticky header, tabular numbers, status dropdown. Click a row for the slide-out drawer with inline editing; each job also has a full page with a side rail |
| Clients | Search, add client (name, phone, address, units, contract and renewal date), add job. Drawer plus full page |
| Invoices | Waiting for payment, to invoice, paid. Draft an invoice (goes to Approvals) and mark it paid by hand |
| Approvals | Drafts (customer replies, service reports, invoices) labelled "Draft, waiting for your OK", with Approve and Edit |
| My jobs today | Phone-friendly list for a technician: directions, call, notes, photo upload, mark done (which drafts a service report for the office) |

## Run it locally

```bash
npm install
npm run dev            # Vite dev server with the Worker, http://localhost:5173
# or, closer to production:
npm run build
npx vite preview       # runs the built Worker and assets in workerd, http://localhost:4173
```

Checks and screenshots (needs Chrome or Chromium; Playwright is a dev dependency):

```bash
npm run build && npx vite preview --port 4173 &
npm run screenshots    # runs 16 checks and saves PNGs to screenshots-review/
```

`npm run typecheck` runs TypeScript for both the app and the Worker.

**Choosing who goes.** The Add job form, the Book form for a waiting job, and the job drawer and full job page use a "Choose who goes" list instead of a technician dropdown. Each technician's row says in plain words if they are free at the chosen time (for example "Free at 14:00, 1 job that day"), busy ("Busy 13:00 to 15:00 with Ms Liew") or on leave. People on leave cannot be picked.

## How it fits together

```
src/                    React app (Vite, React 19, Tailwind 4, dnd-kit, React Router)
  data/types.ts         Client, Job, Technician, Approval types; service price list
  data/seed.ts          Island Aircon sample data
  data/adapter.ts       DataAdapter interface the UI talks to
  data/demoAdapter.ts   Demo: localStorage
  data/googleAdapter.ts Google: calls the Worker API below
  data/store.tsx        App state, rules (e.g. Done sets next visit), activity log, toasts
worker/
  index.ts              Hono API: /api/config, /api/data, /api/clients, /api/jobs, /api/availability
  google.ts             Google Sheets and Calendar over REST, service-account JWT signed with Web Crypto
  sync.ts               Sheet-to-Calendar sync (cron every 5 minutes and POST /api/sync)
sheet-template/         The sample data as CSV, one file per Sheet tab
scripts/                Screenshot and check script; CSV export of the seed data
wrangler.jsonc          Worker config: assets with SPA fallback, /api/* goes to the Worker first
```

The app asks `/api/config` on start. If the Worker has no Google secrets it answers `demo`, and everything stays in the browser. The `googleapis` Node library does not run on Workers, so `worker/google.ts` signs the service-account JWT itself with Web Crypto and calls the REST endpoints with `fetch`.

**One job ID everywhere.** Each job has one ID (e.g. `IA-1018`). It is the first column of its row in the Jobs tab, and it is stored on the job's calendar event as a private extended property (`jobId=IA-1018`). The Worker finds the event with `privateExtendedProperty=jobId=IA-1018`, so moving a job to another technician moves the event to that technician's calendar, and changing the time patches it.

Kept in the browser in both modes: approval drafts, the recent changes list, technician photos and the chosen date. Moving these to the Sheet or Drive is a later step.

## Switching on Google mode

You need a Google account (ideally the firm's Google Workspace), a Google Sheet and one calendar per technician.

1. **Google Cloud project.** Go to <https://console.cloud.google.com/>, create a project (e.g. `island-aircon`).
2. **Turn on the APIs.** In *APIs and services > Library*, enable **Google Sheets API** and **Google Calendar API**.
3. **Service account.** In *IAM and admin > Service accounts*, create one (e.g. `jobs-app`). No roles are needed. Open it, go to *Keys > Add key > Create new key > JSON*, and download the key file. Keep it safe and never commit it (`service-account*.json` is in `.gitignore`).
4. **The Sheet.** Create a Google Sheet with tabs named exactly `Clients`, `Jobs`, `Technicians` and `Leave`, with these headers in row 1:
   - Clients: `client_id, name, phone, address, units, contract, renewal_date, created_at, notes`
   - Jobs: `job_id, client_id, date, start, duration_mins, technician_id, service, price, status, last_service, next_visit, notes, invoice_no, invoice_sent_at, paid_at, calendar_event_id`
   - Technicians: `technician_id, name, phone, calendar_id, colour, leave_dates`
   - Leave: `leave_id, technician_id, from_date, to_date, type, notes, calendar_event_id, status`

   **Leave.** The Leave tab is the master list for leave, one row per leave. `from_date` and `to_date` are inclusive (`YYYY-MM-DD`), `type` is `annual`, `MC` or `off`, and `status` is `active` or `cancelled`. The app adds the Leave tab with its headers if the Sheet does not have one. The old `leave_dates` column on the Technicians tab is still read so older Sheets keep working, but the app no longer writes to it.

   To start with the sample data, import the CSVs in `sheet-template/` (*File > Import > Upload*, "Replace current sheet" on each tab) and **untick "Convert text to numbers, dates, and formulas"** so phone numbers and dates stay as typed. Dates are stored as `YYYY-MM-DD` and times as `HH:MM`; the Worker also accepts day-first dates like `8/12/2026`.
5. **Share the Sheet** with the service account's email (`...@....iam.gserviceaccount.com`) as **Editor**. The Sheet ID is the long part of its URL between `/d/` and `/edit`.
6. **Calendars.** Create one Google Calendar per technician (or use each technician's own). In each calendar's *Settings and sharing > Share with specific people*, add the service account email with **Make changes to events**. Copy each *Calendar ID* (under *Integrate calendar*) into the `calendar_id` column of the Technicians tab. A technician counts as on leave on a day if an active Leave row covers it, an old `leave_dates` value lists it, or their calendar has an all-day event titled with the word "Leave", "MC" or "Off". The same leave is never counted twice: calendar events the app created carry the `leave_id` and are matched to their Leave row.

**Mark on leave.** On the Today screen, "Mark on leave" opens a small form (from and to dates, type, notes). It adds a Leave row and an all-day event on that technician's calendar titled `Leave`, `MC` or `Off` to match the type, with the `leave_id` in a private extended property (`leaveId`). "Mark as working" marks the Leave row `cancelled` and deletes its calendar event. It also deletes all-day Leave, MC or Off events on that day that were added straight in Google Calendar and have no active Leave row. In demo mode the same buttons keep a Leave list in the browser, and Today and Schedule show leave the same way.

**"This week" tab.** A read-only tab, one block per day from Monday to Saturday of the current week, showing technician, time, client, service and status for each job, plus who is on leave that day. It is built only from formulas (FILTER, SORT and TEXTJOIN) over Jobs, Clients, Technicians and Leave, so it never holds its own data. In Google mode the app creates it and writes the formulas if it is missing. The exact formulas are in [`sheet-template/This-week-formulas.md`](sheet-template/This-week-formulas.md).
7. **Secrets on the Worker** (each command prompts for the value, so it never lands in your shell history):

   ```bash
   npx wrangler secret put GOOGLE_SHEET_ID
   npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_JSON   # paste the whole JSON key file
   # optional: npx wrangler secret put TIME_ZONE          # defaults to Asia/Singapore
   ```

   Instead of the JSON, you can set `GOOGLE_CLIENT_EMAIL` and `GOOGLE_PRIVATE_KEY`. For local testing, copy `.dev.vars.example` to `.dev.vars` (ignored by git) and run `npm run build && npx vite preview`.

8. Reload the app. The sidebar shows "Live: Google Sheets and Calendar" instead of "Demo data".

**Protect it before real data goes in.** In Google mode, anyone with the link can read and change the Sheet through the app. Put the Worker behind **Cloudflare Access** (Zero Trust > Access > Applications > add the Worker's hostname, allow the owner's and staff emails) before switching Google mode on for a real firm.

**Good to know.** Changes made straight in the Sheet show in the app within about a minute, and on the calendars within about 5 minutes (see below). If two people change the same job at once, the later save wins. A Workers Paid plan is not needed for a demo, but check Cloudflare's current plan limits before using it for a paying client.

## Sheet-first design and the calendar sync

The Google Sheet is the **source of truth**. In a real client setup the AI agent on WhatsApp (or email) writes new bookings, changes, cancellations and leave straight into the Sheet, and the business can work with just WhatsApp, Google Sheets and the calendars. The dashboard is an optional add-on for seeing and editing the same Sheet.

Because of that, calendar events cannot rely on someone saving through the dashboard. A **sync** in the Worker (`worker/sync.ts`) reads the Jobs, Technicians, Clients and Leave tabs and brings each technician's Google Calendar in line with the Sheet:

- **Create.** A job row with a date, start time and technician, and no event yet, gets an event on that technician's calendar. The event ID is written back to `calendar_event_id`.
- **Move or update.** If the date, time, duration, technician, customer, service, status or notes changed, the event is moved or patched.
- **Cancel or remove.** If the status is `Cancelled`, or the job no longer has a date, start time and technician, its event is deleted. If a row was deleted from the Sheet, its app-created event (marked with the private `jobId` property) is deleted too. Events without that property, such as personal appointments, are never touched.
- **Leave.** Active Leave rows get their all-day Leave, MC or Off event (marked with `leaveId`); cancelled or deleted Leave rows lose it.
- **Matching.** A job is matched to its event by `jobId`, even when `calendar_event_id` is blank, so running the sync twice never creates duplicates. Duplicate events for the same job are removed.
- **Old jobs.** Jobs and leave that ended more than 30 days ago are left alone.
- **Efficient.** One read of the Sheet, one listing per technician calendar, and one batched write of `calendar_event_id` values back to the Sheet. Each run logs a short summary of counts only, with no customer details.

**When it runs**

- **Every 5 minutes**, on a Cloudflare Workers Cron Trigger (`*/5 * * * *`), only when Google mode is configured. So a change written straight into the Sheet reaches the calendar within about 5 minutes.
- **On demand**, with `POST /api/sync`, or the **Sync now** button in the dashboard sidebar. The endpoint is behind the same Cloudflare Access protection as the rest of the app.

The cron trigger is set only on the live Worker, through the `live` environment in `wrangler.jsonc`. The Vite build writes its own deploy config and drops environments, so after deploying the live Worker, set the schedule with the API if it is missing:

```bash
npm run build
npx wrangler deploy --name island-aircon-live          # keeps the live Worker's secrets
curl -X PUT "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts/island-aircon-live/schedules"   -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H "content-type: application/json"   -d '[{"cron":"*/5 * * * *"}]'
```

The public demo Worker has no cron trigger, and even if one were added the scheduled sync does nothing while Google mode is off.

**Dashboard refresh.** In Google mode, while the tab is visible, the dashboard reloads the Sheet about every 60 seconds and shows **Last synced** in the sidebar. It skips a refresh while a save is in flight, while you are typing in a field, or while an add or leave form is open, so an open drawer or an edit in progress is not disturbed. It also refreshes when you come back to the tab.

**Writing the Sheet from an agent.** Give each new job a unique `job_id`, fill `client_id`, `date` (`YYYY-MM-DD`), `start` (`HH:MM`), `duration_mins` and `technician_id`, and leave `calendar_event_id` empty. To cancel, set `status` to `Cancelled` rather than deleting the row (either works). Do not edit `calendar_event_id` by hand.

## Deploy to Cloudflare

Needs a Cloudflare account. Either log in once with `npx wrangler login` (opens a browser), or set an API token with the **Edit Cloudflare Workers** template:

```bash
export CLOUDFLARE_API_TOKEN=...       # or: npx wrangler login
export CLOUDFLARE_ACCOUNT_ID=...      # only if the token covers more than one account
npm ci
npm run deploy                        # = npm run build && wrangler deploy
```

This creates (or updates) a Worker called `island-aircon-demo` and prints its URL, e.g. `https://island-aircon-demo.<your-subdomain>.workers.dev`. Check what will be uploaded first with `npm run build && npx wrangler deploy --dry-run`.

## GitHub

The code is meant for a private repo, `sethchongss/island-aircon-demo`:

```bash
gh repo create sethchongss/island-aircon-demo --private --source=. --remote=origin --push
# or, if the empty repo already exists:
git remote add origin git@github.com:sethchongss/island-aircon-demo.git
git push -u origin main
```

Optional: in the Cloudflare dashboard, *Workers and Pages > island-aircon-demo > Settings > Builds*, connect the GitHub repo so every push to `main` deploys (build command `npm run build`, deploy command `npx wrangler deploy`).

## Tests

```bash
npm test          # Worker API tests with Google Sheets and Calendar mocked (Vitest)
npm run typecheck
npm run build && npx vite preview --port 4173 &
npm run screenshots   # browser checks of the demo, saves screenshots
```
