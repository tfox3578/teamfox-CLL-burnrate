# Changelog

Version format: v[DD][MM].[YYYY] (day, month, year). The build checksum is a SHA-256 of the app files, computed when the app loads.

## v1212.2026
- App icon (SERVPRO orange #FF6600, charcoal): home-screen icons for iPhone / iPad, browser tab icons, install manifest so it opens full-screen like an app
First app version, rebuilt from Burn Rate Excel v1.1.14 2025 as an estimating tool for client pricing.
- Estimates list with status (Draft, Sent, Won, Lost), templates, revisions (Rev 1, Rev 2) and duplicates
- Build screen: set the duration once; labor (crew x hrs/day x days + OT at 1.5x), equipment (units x days), consumables, Schedule D subcontract and Schedule E misc. expenses with markup, per diem
- Changing the duration moves every line that was on the old duration
- Search-to-add picker with recently used items; custom items for anything not on the sheet
- Premium rate toggle (75 mi of NYC / storm), small tools allowance, weekly rate option (5 of 7 days), quick consumables at % of labor, contingency %
- Client Estimate: printable / PDF quote with company header, scope, line detail or schedule totals, optional unit rates, terms and assumptions
- Schedule D is subcontract only; new Schedule E · Misc. Expenses for other costs (description, qty, cost each) with its own markup % (20% default)
- Auto items (tagged Auto; delete any that don't fit, restore later): supervisor per crew size, PM / PC / safety officer hours, crew vans (cargo/passenger van, 3 people each, RS + Skilled + General Labor), own vehicle each day for PM / Sr. PM / PC, PPE by water category, demo gloves (leather, 1 pair per field worker per demo day), air scrubber filters, carpet air movers / large LGR dehumidifiers (100+ PPD) / 1,000 CFM air scrubbers at 2 air changes per hour; air movers = affected sq ft / 70; dehumidifiers = sq ft x ceiling height / 50 / 110 pints per day. Starting ratios live in rates.js (AUTO_RULES)
- Phases (optional): set days per phase (default Demo / Extraction, Drying, Final cleaning / Equipment removal); lines pick their phases and get their days automatically; the same item can be added once per phase
- Staffing ratio set at the start of each job, Restoration Supervisor : Skilled Labor : General Labor (default 1 : 2 : 6); enter SL and GL and supervisors follow, per phase; "Start from supervisors" fills SL and GL from an RS count; one PM for the job at set hrs/day
- Job start date (optional): phases get real dates (shown on the client estimate), off days skipped (Sunday on a 6-day week, Sat-Sun on a 5-day week), OT only on actual Saturdays and Sundays
- Work week (5/6/7 days): labor uses work days, equipment uses calendar days
- OT from the schedule: hours over the OT threshold and weekend days bill at 1.5x
- Management Fee: per person-hour for customer or outside workers we direct (no OT, no small tools, not counted as our crew)
- Meals per diem: enter $ per person per day; people and days carry over from Schedule A (Management Fee people excluded)
- Equipment pickup crew (phases on): 1 RS + 1 RT per 30 pieces of equipment, 8 hrs, plus vans, in the final / removal phase when no crew is in it
- Drying monitoring: 1 RS + 1 RT, 3 hrs per drying day, plus a van, when no crew is on the job during drying
- Travel time on lodging jobs: everyone on Schedule A, 2 hrs each way (editable) at the regular rate
- Antimicrobial: SERVPROXIDE, 1 gallon per 1,000 affected sq ft (one application)
- Lodging: enter $ per room per night and crew per room (default 2); Schedule A crew share rooms, PM / Sr. PM / PC get their own; nights = work days minus 1
- Suggested NTE: estimate total + buffer (10% default) rounded up to the nearest $1,000; optional line on the client estimate
- Pre-send warnings: no supervisor, equipment with no labor, long shifts, $0 rates, missing costs, lines longer than the job, weekly rate check, no tax state, missing client/address
- Sales tax by state: NJ (6.625%), PA (6%, Allegheny 7%, Philadelphia 8%), NY (county / city rates, or enter one); pick which schedules are taxed; mark exempt with capital improvement or exempt-organization certificate #
- Excel export
- Rate Sheet by year: edit, add, retire items, start a new year from the last, Excel import/export, download rates.js; reprice an estimate to a new sheet
- Fixes vs the Excel: Contents consumables (Box - Small through Wrap - Stretch) were priced from the row above; Safety/Site and Trailers "avg per day" were not divided by days
