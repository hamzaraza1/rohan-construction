# Rohan Construction: Project & Finance ERP

Simple project and money tracking for Rohan Construction.

## Current stage: Stage 1 (frontend prototype)

| Stage | What | Status |
|---|---|---|
| 1 | Complete interactive frontend with demo data | **Ready for review** |
| 2 | PostgreSQL, Prisma, login, APIs, file uploads | Waits for frontend approval |
| 3 | Testing, Docker, Hostinger KVM 2 deployment, HTTPS, backups | After Stage 2 |

Stage 1 has **no database, no backend and no real login**. Data is held in the browser
(localStorage), so anything you add survives a refresh, but only in that browser.

The app **starts empty**, and the dashboard shows a step-by-step "Getting started" guide.
In **Settings → Data** you can:
- **Clear all data:** start fresh.
- **Load sample data:** 7 example projects.

## Run it

Requires Node.js 22+.

```bash
npm install
npm run dev          # http://localhost:3000
```

Production-style run:

```bash
npm run build
npm start            # http://localhost:3000
```

Sign in with `hamza@rohanconstruction.pk` and any password of 6+ characters.

## Modules

- **Dashboard:** company totals, cash flow chart, biggest payables, recent transactions, project summary.
- **Projects:** two contract types: **With Material**, and **Labour rate** (client buys material; Rs. per Sq ft × covered area fills the contract amount; no vendor or material buttons on the site). Cards and table view. Project page tabs:
  overview, client payments, vendors, contractors, site expenses, withdrawals, cash book.
- **Client payments:** cash, bank transfer, cheque.
- **Vendors:** one simple entry per purchase, kept separately per site, with a
  **Paid / Partly paid / Unpaid** dropdown. For partly paid you enter how much was paid; the rest shows as unpaid. Only the paid part counts as an expense.
  - A payment can list the material it is for: item, size/grade, quantity, unit and rate, e.g.
    Steel 12mm · 2.5 Ton × Rs. 265 per Kg. Items bought in Ton can be priced per Kg (the default) or per Ton. The amount is worked out from the items.
    Leave the items empty for a plain payment such as an advance.
  - **Advance payment:** money given before material comes (button on the vendor page, or
    "Advance payment" in the entry form). Later material can be marked "Paid from advance":
    it is taken from the advance, with no new cash out. Advance left is shown per vendor per site.
  - "Material received" shows the total of each item per site.
  - Units are your own too: "+ Add new unit" in the unit dropdown, or in Settings.
- **Contractors:** each contractor has a separate ledger per site, with work bills and
  payments (advance / installment) and a running balance.
  - **Contract:** the total agreed with a contractor for one site (e.g. a sublet), with a
    free-text "Not included in this contract" field (e.g. colour, steel work like grills/doors).
    The rate it was given at (e.g. Rs. 350 per Sq ft); rate × total quantity fills the contract amount.
    Remaining to pay = contract + extra bills − payments.
- **Material** (sidebar): one page for all material coming to the sites. "Add material" asks
  where it came from (vendor or market), then which site. Filter by site, vendor/market and
  paid/unpaid; "Totals by item" shows the total quantity of each item per site.
- **Market purchases:** things bought straight from the market for one site, not from a vendor
  (membrane sheet, charpai, water cooler, layout accessories). Items with quantity × rate, shop
  name and receipt. Saved as a site expense in the "Market purchase" category.
- **Site expenses:** small site costs (transport, fuel, daily labour, misc.), with receipt attachment.
  Categories are your own: add one from the expense form ("+ Add new category") or in Settings.
  A category already used by an expense cannot be removed.
- **Partner withdrawals:** partner-wise and project-wise.
- **Reports:** project-wise, cash book, vendor payments, contractor ledgers, client payments,
  site expenses, withdrawals. Export to Excel (CSV) or print / save as PDF.
- **Settings:** company details, admin login email, partners, expense categories, units, clear data / load sample data.

## Money rules

- **Contractor ledger balance** (per contractor, per site) = bills − payments. Vendors have no running balance, only paid and unpaid totals.
  Positive = we owe them. Negative = advance with them.
- **Total expenses** = vendor payments + contractor payments + site expenses + partner withdrawals.
- **Cash in hand** = client payments − total expenses.
- Partner withdrawals count in total expenses and are taken out of the site they were drawn from.

All formulas are in `src/lib/calculations.ts`.

## Checks

```bash
npm run typecheck
npm run lint
E2E_BASE=http://localhost:3000 node e2e-interactions.cjs   # needs the app running
```

`e2e-interactions.cjs` drives the app in a browser (78 checks). Among them:
- form validation
- creating a project
- vendor payments with items (quantity × rate), contractor site ledgers with running balance
- client payment, expense with receipt and withdrawal
- sorting, pagination and filters
- delete confirmation
- Excel export
- saving after reload
- mobile navigation
- empty start, sample data and clearing data

## Code layout

```
src/app/login                 login page
src/app/(app)/…               all signed-in pages (sidebar + topbar layout)
src/components/ui             reusable UI: Button, Card, DataTable, Modal, Tabs, fields…
src/components/forms          all forms
src/components/domain         tables, ledgers, vendor/contractor pages
src/lib/mock-data.ts          demo data (deterministic)
src/lib/calculations.ts       every money formula
src/lib/store.tsx             in-browser demo store (replaced by the API in Stage 2)
```
