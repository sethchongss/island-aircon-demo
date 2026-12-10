# "This week" tab: formulas

A read-only tab that shows the current week (Monday to Saturday), built only from formulas over the Jobs, Clients, Technicians and Leave tabs. It holds no data of its own.

In Google mode the app creates this tab and writes these formulas the first time it loads the Sheet and finds no "This week" tab. To have the app rewrite them later, call `POST /api/setup/this-week`. To build it by hand, add a tab named exactly `This week` and paste each formula below into the cell shown.

Layout: row 1 is the title. Rows 3 and 4 are a small helper area with the date of each day of the week (B4 = Monday ... G4 = Saturday); hide rows 3 and 4 if you like. Then there is one block per day, 16 rows each: Monday starts at row 5, Tuesday at row 21, and so on. Each block has a blank row, a day heading, a column header row, 12 rows for jobs and one line saying who is on leave.

Formulas use commas between arguments (Singapore, UK and US locales). In locales that use semicolons, change the commas to semicolons.

- `A1`: `="This week: "&TEXT((TODAY()-WEEKDAY(TODAY(),2)+1),"dd mmm")&" to "&TEXT((TODAY()-WEEKDAY(TODAY(),2)+1)+5,"dd mmm yyyy")&"  (read-only, built from the Jobs and Leave tabs)"`
- `A3`: `(label) Helper row (hidden): dates of this week`
- `B3`: `(label) Mon`
- `C3`: `(label) Tue`
- `D3`: `(label) Wed`
- `E3`: `(label) Thu`
- `F3`: `(label) Fri`
- `G3`: `(label) Sat`
- `B4`: `=(TODAY()-WEEKDAY(TODAY(),2)+1)+0`
- `C4`: `=(TODAY()-WEEKDAY(TODAY(),2)+1)+1`
- `D4`: `=(TODAY()-WEEKDAY(TODAY(),2)+1)+2`
- `E4`: `=(TODAY()-WEEKDAY(TODAY(),2)+1)+3`
- `F4`: `=(TODAY()-WEEKDAY(TODAY(),2)+1)+4`
- `G4`: `=(TODAY()-WEEKDAY(TODAY(),2)+1)+5`
- `A6`: `=TEXT($B$4,"ddd dd mmm yyyy")`
- `A7`: `(label) Technician`
- `B7`: `(label) Time`
- `C7`: `(label) Client`
- `D7`: `(label) Service`
- `E7`: `(label) Status`
- `A8`: `=IFERROR(SORT(FILTER({IFERROR(IF(ROWS(Jobs!F2:F)=0,"",VLOOKUP(Jobs!F2:F,Technicians!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!D2:D),IFERROR(IF(ROWS(Jobs!B2:B)=0,"",VLOOKUP(Jobs!B2:B,Clients!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!G2:G),IF(ROWS(Jobs!A2:A)=0,"",Jobs!I2:I)},Jobs!A2:A<>"",ARRAYFORMULA(IF(ISNUMBER(Jobs!C2:C),Jobs!C2:C,IFERROR(DATEVALUE(Jobs!C2:C),0)))=$B$4),2,TRUE),"No jobs")`
- `A20`: `=IF(TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$B$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$B$4)),""))="","On leave: nobody","On leave: "&TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$B$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$B$4)),"")))`
- `A22`: `=TEXT($C$4,"ddd dd mmm yyyy")`
- `A23`: `(label) Technician`
- `B23`: `(label) Time`
- `C23`: `(label) Client`
- `D23`: `(label) Service`
- `E23`: `(label) Status`
- `A24`: `=IFERROR(SORT(FILTER({IFERROR(IF(ROWS(Jobs!F2:F)=0,"",VLOOKUP(Jobs!F2:F,Technicians!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!D2:D),IFERROR(IF(ROWS(Jobs!B2:B)=0,"",VLOOKUP(Jobs!B2:B,Clients!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!G2:G),IF(ROWS(Jobs!A2:A)=0,"",Jobs!I2:I)},Jobs!A2:A<>"",ARRAYFORMULA(IF(ISNUMBER(Jobs!C2:C),Jobs!C2:C,IFERROR(DATEVALUE(Jobs!C2:C),0)))=$C$4),2,TRUE),"No jobs")`
- `A36`: `=IF(TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$C$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$C$4)),""))="","On leave: nobody","On leave: "&TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$C$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$C$4)),"")))`
- `A38`: `=TEXT($D$4,"ddd dd mmm yyyy")`
- `A39`: `(label) Technician`
- `B39`: `(label) Time`
- `C39`: `(label) Client`
- `D39`: `(label) Service`
- `E39`: `(label) Status`
- `A40`: `=IFERROR(SORT(FILTER({IFERROR(IF(ROWS(Jobs!F2:F)=0,"",VLOOKUP(Jobs!F2:F,Technicians!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!D2:D),IFERROR(IF(ROWS(Jobs!B2:B)=0,"",VLOOKUP(Jobs!B2:B,Clients!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!G2:G),IF(ROWS(Jobs!A2:A)=0,"",Jobs!I2:I)},Jobs!A2:A<>"",ARRAYFORMULA(IF(ISNUMBER(Jobs!C2:C),Jobs!C2:C,IFERROR(DATEVALUE(Jobs!C2:C),0)))=$D$4),2,TRUE),"No jobs")`
- `A52`: `=IF(TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$D$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$D$4)),""))="","On leave: nobody","On leave: "&TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$D$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$D$4)),"")))`
- `A54`: `=TEXT($E$4,"ddd dd mmm yyyy")`
- `A55`: `(label) Technician`
- `B55`: `(label) Time`
- `C55`: `(label) Client`
- `D55`: `(label) Service`
- `E55`: `(label) Status`
- `A56`: `=IFERROR(SORT(FILTER({IFERROR(IF(ROWS(Jobs!F2:F)=0,"",VLOOKUP(Jobs!F2:F,Technicians!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!D2:D),IFERROR(IF(ROWS(Jobs!B2:B)=0,"",VLOOKUP(Jobs!B2:B,Clients!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!G2:G),IF(ROWS(Jobs!A2:A)=0,"",Jobs!I2:I)},Jobs!A2:A<>"",ARRAYFORMULA(IF(ISNUMBER(Jobs!C2:C),Jobs!C2:C,IFERROR(DATEVALUE(Jobs!C2:C),0)))=$E$4),2,TRUE),"No jobs")`
- `A68`: `=IF(TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$E$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$E$4)),""))="","On leave: nobody","On leave: "&TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$E$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$E$4)),"")))`
- `A70`: `=TEXT($F$4,"ddd dd mmm yyyy")`
- `A71`: `(label) Technician`
- `B71`: `(label) Time`
- `C71`: `(label) Client`
- `D71`: `(label) Service`
- `E71`: `(label) Status`
- `A72`: `=IFERROR(SORT(FILTER({IFERROR(IF(ROWS(Jobs!F2:F)=0,"",VLOOKUP(Jobs!F2:F,Technicians!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!D2:D),IFERROR(IF(ROWS(Jobs!B2:B)=0,"",VLOOKUP(Jobs!B2:B,Clients!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!G2:G),IF(ROWS(Jobs!A2:A)=0,"",Jobs!I2:I)},Jobs!A2:A<>"",ARRAYFORMULA(IF(ISNUMBER(Jobs!C2:C),Jobs!C2:C,IFERROR(DATEVALUE(Jobs!C2:C),0)))=$F$4),2,TRUE),"No jobs")`
- `A84`: `=IF(TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$F$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$F$4)),""))="","On leave: nobody","On leave: "&TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$F$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$F$4)),"")))`
- `A86`: `=TEXT($G$4,"ddd dd mmm yyyy")`
- `A87`: `(label) Technician`
- `B87`: `(label) Time`
- `C87`: `(label) Client`
- `D87`: `(label) Service`
- `E87`: `(label) Status`
- `A88`: `=IFERROR(SORT(FILTER({IFERROR(IF(ROWS(Jobs!F2:F)=0,"",VLOOKUP(Jobs!F2:F,Technicians!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!D2:D),IFERROR(IF(ROWS(Jobs!B2:B)=0,"",VLOOKUP(Jobs!B2:B,Clients!A2:B,2,FALSE)),""),IF(ROWS(Jobs!A2:A)=0,"",Jobs!G2:G),IF(ROWS(Jobs!A2:A)=0,"",Jobs!I2:I)},Jobs!A2:A<>"",ARRAYFORMULA(IF(ISNUMBER(Jobs!C2:C),Jobs!C2:C,IFERROR(DATEVALUE(Jobs!C2:C),0)))=$G$4),2,TRUE),"No jobs")`
- `A100`: `=IF(TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$G$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$G$4)),""))="","On leave: nobody","On leave: "&TEXTJOIN(", ",TRUE,IFERROR(FILTER(ARRAYFORMULA(IFERROR(VLOOKUP(Leave!B2:B,Technicians!A2:B,2,FALSE),Leave!B2:B)&" ("&Leave!E2:E&")"),Leave!A2:A<>"",LOWER(Leave!H2:H)<>"cancelled",ARRAYFORMULA(IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0))<=$G$4),ARRAYFORMULA(IF(Leave!D2:D="",IF(ISNUMBER(Leave!C2:C),Leave!C2:C,IFERROR(DATEVALUE(Leave!C2:C),0)),IF(ISNUMBER(Leave!D2:D),Leave!D2:D,IFERROR(DATEVALUE(Leave!D2:D),0)))>=$G$4)),"")))`

Later days repeat the Monday block with the day cell moved on: C4 for Tuesday, D4 for Wednesday, E4 for Thursday, F4 for Friday and G4 for Saturday.
