/**
 * The "This week" tab: read-only, built only from formulas over Jobs, Technicians, Clients and Leave.
 * Layout: a title row, then one block per day, Monday to Saturday. Each block has a day heading,
 * a column header row and 12 rows for jobs (FILTER), then a line listing who is on leave.
 *
 * Formulas are written for Sheets locales that use commas between arguments and commas to put
 * array columns side by side (en_SG, en_GB, en_US). In semicolon locales (de_DE, id_ID, ...) the
 * commas must be changed to semicolons.
 */

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];


/** Monday of the current week. */
const MONDAY = "(TODAY()-WEEKDAY(TODAY(),2)+1)";

/** A date column as real dates, whether the Sheet stores real dates or YYYY-MM-DD text. */
function asDate(col: string) {
  return `ARRAYFORMULA(IF(ISNUMBER(${col}),${col},IFERROR(DATEVALUE(${col}),0)))`;
}

const COL = (i: number) => "BCDEFG"[i];

export const DAY_HEADER_ROW = ["Helper row (hidden): dates of this week", ...DAY_NAMES];
export const HELPER_ROW = ["", ...DAY_NAMES.map((_, i) => `=${MONDAY}+${i}`)];

export function thisWeekTitleFormula() {
  return `="This week: "&TEXT(${MONDAY},"dd mmm")&" to "&TEXT(${MONDAY}+5,"dd mmm yyyy")&"  (read-only, built from the Jobs and Leave tabs)"`;
}

export function thisWeekDayHeadingFormula(i: number) {
  return `=TEXT($${COL(i)}$4,"ddd dd mmm yyyy")`;
}

/**
 * Jobs on the day, ordered by start time: technician, time, client, service, status.
 * The data has up to 16 columns (Jobs A-P): date is C, start D, technician F, client B, service G, status I.
 * Name lookups are guarded so they still work when the Jobs tab is empty.
 */
export function thisWeekJobsFormula(i: number) {
  const day = `$${COL(i)}$4`;
  const col = (c: string) => `IF(ROWS(Jobs!A2:A)=0,"",Jobs!${c}2:${c})`;
  const tech = `IFERROR(IF(ROWS(Jobs!F2:F)=0,"",VLOOKUP(Jobs!F2:F,Technicians!A2:B,2,FALSE)),"")`;
  const client = `IFERROR(IF(ROWS(Jobs!B2:B)=0,"",VLOOKUP(Jobs!B2:B,Clients!A2:B,2,FALSE)),"")`;
  return (
    `=IFERROR(SORT(FILTER({${tech},${col("D")},${client},${col("G")},${col("I")}},` +
    `Jobs!A2:A<>"",${asDate("Jobs!C2:C")}=${day}),2,TRUE),"No jobs")`
  );
}

/** Who is on leave that day: active Leave tab rows, plus old leave_dates values not already in Leave. */
export function thisWeekLeaveFormula(i: number) {
  const day = `$${COL(i)}$4`;
  // Leave dates as numbers (real dates or YYYY-MM-DD text). An empty to_date means a one-day leave.
  const from = `IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))`;
  const to = `IF(Leave!D2:D="",${from},IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))`;
  const fromLeave =
    `IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),` +
    `Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(${from}<=${day}),ARRAYFORMULA(${to}>=${day})),"")`;
  return `=IF(TEXTJOIN(", ",TRUE,${fromLeave})="","On leave: nobody","On leave: "&TEXTJOIN(", ",TRUE,${fromLeave}))`;
}

export const THIS_WEEK_JOB_ROWS = 12;

/**
 * Grid of formulas for A1 onwards. Rows (1-based):
 * 1 title, 3 labels, 4 helper values (a hidden area holding the date of each day of the week,
 * B4 = Monday ... G4 = Saturday, so every day block can refer to $B$4 ... $G$4), then for each day a block of 16 rows: blank, heading, column headers,
 * 12 job rows (the QUERY sits in the first), on-leave line.
 */
export function thisWeekGrid(): string[][] {
  const grid: string[][] = [[thisWeekTitleFormula()], [], DAY_HEADER_ROW, HELPER_ROW];
  DAY_NAMES.forEach((_, i) => {
    grid.push([]);
    grid.push([thisWeekDayHeadingFormula(i)]);
    grid.push(["Technician", "Time", "Client", "Service", "Status"]);
    grid.push([thisWeekJobsFormula(i)]);
    for (let r = 1; r < THIS_WEEK_JOB_ROWS; r++) grid.push([]);
    grid.push([thisWeekLeaveFormula(i)]);
  });
  return grid;
}
