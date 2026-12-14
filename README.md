# Burn Rate Estimator: Commercial Large Loss T&M

SERVPRO Team Fox estimating tool for time-and-material commercial and large loss work. Builds client pricing from the yearly price sheet. Replaces "Burn Rate Excel - Quick Calculation" in Company Files - Public > Commercial Large Loss.

Designed and maintained by Tyler Fox (tfox@servproteamfox.com).

## Install it like an app
- **iPhone / iPad:** open the team link in Safari, tap Share, then **Add to Home Screen**.
- **Computer (Chrome or Edge):** open the link and click the install icon in the address bar (or menu > Install Burn Rate Estimator).
It opens full-screen with the orange Burn Rate icon.

## Building an estimate
1. **+ New estimate** (or **Use template**). Fill in job info, scope and the price sheet year on **Setup**.
2. **Build**: set the estimated duration, then tap **+ Add** under each schedule and search for items. Labor is crew x hours/day x days, plus OT hours/day at 1.5x. Equipment is units x days. New lines default to the estimate's duration; change the duration and those lines follow.
3. Toggle premium rates, weekly equipment rate, quick consumables (% of labor) and contingency as needed. The total updates live.
4. **Client Estimate**: choose line detail or schedule totals, show or hide unit rates, then **Print / Save PDF** or **Export to Excel**.
5. Need changes after it's sent? **Setup > Create revision** keeps the original and makes Rev 1, Rev 2, and so on.

Save a typical job as a template (**Setup > Save as template**) to start similar estimates in seconds.

## Sales tax
Pick the state on the Build screen (totals panel) or Setup: NJ, PA or NY, then the county / city where the work is. The app fills the rate and which schedules get taxed, based on each state's rules:
- **NJ**: repair and maintenance of real property is taxable, including water removal and mold remediation. All schedules taxed by default.
- **PA**: building repair isn't taxed to the customer (the contractor pays tax on materials). Building cleaning services are taxable, so tick the schedules that cover cleaning. Nothing taxed by default.
- **NY**: repair and maintenance is taxable; rate depends on county / city. Choose "Other" for a location not listed and type the rate.

Tap a schedule to turn tax on or off for it. If the customer gives you an exemption certificate (NJ ST-8 / ST-5, NY ST-124 / ST-119.1, PA REV-1220), set it to exempt and enter the certificate #. Tax rates live in `rates.js` under `TAX_RATES`; update them there and push, same as prices. Not tax advice: confirm unusual jobs with your accountant.

## Where the data lives
Estimates save in the browser you're using. To share one, use **Setup > Export estimate file** and save it to the shared drive; a teammate opens it with **Import estimate file**. The home screen reminds you to back up.

## Updating prices (new year, new items)
1. Open **Rate Sheet** and click **+ Start new year** (copies last year).
2. Change rates, add items, or tick **Retired** for items you no longer bill. Or **Export to Excel**, edit, then **Import from Excel**.
3. Click **Download rates.js** and upload it to this repo (replace the old file).
4. Everyone gets the new prices on their next refresh. Check the price checksum on the Rate Sheet to confirm.

Lines keep the rate they were added at. To move an older estimate to new prices, use **Setup > Reprice all lines**.

## Releasing an app update
1. Change `APP_VERSION` in `version.js` to today's date as v[DD][MM].[YYYY] (12 Dec 2026 = `v1212.2026`).
2. Add an entry at the top of `CHANGELOG.md`.
3. Commit and push to `main`. GitHub Pages (Deploy from a branch: main, root) republishes within a minute or two. The build checksum is worked out from the app files when it loads, so it changes with every update. Version and build show at the bottom of every screen.

## Files
| File | What it is |
|---|---|
| `index.html` | Page shell |
| `app.js` | All app logic |
| `styles.css` | Look, layout and print styles |
| `rates.js` | Price sheets by year (labor, consumables, equipment, per diem) |
| `version.js` | Version number and build checksum |
| `vendor/xlsx.full.min.js` | Excel import/export library (SheetJS, Apache 2.0) |

## How costs are calculated
- Labor: crew x days x (hours x rate + OT hours x 1.5 x rate). Premium column when premium is on. Mitigation labor adds the small tools allowance %.
- Equipment: units x days x daily rate. With weekly rate on, flagged items bill 5 days per 7 (rounded up to whole weeks), same as the Excel.
- Consumables: qty x rate, or the quick option at a % of mitigation labor (20% default, same as the Excel).
- Per diem: rate x qty x days (airfare and mobilization default to 1).
- Schedule D (subcontract): entered cost + markup % (20% default, same as the Excel).
- Schedule E (misc. expenses that aren't subcontract, like dumpsters, permits, parking, tolls): qty x cost each + markup % (20% default, editable on Setup).
- Contingency % applies to the subtotal.
