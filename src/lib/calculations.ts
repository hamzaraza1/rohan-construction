// Every money formula in the app lives here, so the rules are easy to check.
//
//   Vendors: simple entries (with material details), each Paid, Partly paid, Unpaid or
//     "Paid from advance". Only money actually paid is cash out.
//   Vendor advance left (per vendor, per site) = advances given − material settled from advance.
//   Contractor ledger balance (per contractor, per site) = (contract amount + extra bills) − payments
//     positive = we still owe them, negative = advance sitting with them
//   Total expenses = vendor payments + contractor payments + site expenses + partner withdrawals
//     (a withdrawal is taken out of the site it was drawn from)
//   Available cash = client payments − total expenses

import type { DataState, LedgerEntry, PartyType } from "./types";
import { itemLabel } from "./format";

export const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0);

/** Money actually paid out by this entry (vendor entries can be unpaid or partly paid). */
export const paidOf = (e: LedgerEntry) => (e.kind !== "PAYMENT" || e.unpaid || e.fromAdvance ? 0 : Math.min(e.paidAmount ?? e.amount, e.amount));
/** What is still unpaid on a vendor entry. */
export const unpaidOf = (e: LedgerEntry) => (e.kind === "PAYMENT" && !e.fromAdvance && !e.advance ? e.amount - paidOf(e) : 0);
/** Advance given (+) or advance used up by material (−). */
export const advanceOf = (e: LedgerEntry) => (e.advance ? e.amount : e.fromAdvance ? -e.amount : 0);
export const isPaidOut = (e: LedgerEntry) => paidOf(e) > 0;
export type VendorStatus = "PAID" | "PARTLY" | "UNPAID" | "FROM_ADVANCE" | "ADVANCE";
export const vendorStatus = (e: LedgerEntry): VendorStatus =>
  e.advance ? "ADVANCE" : e.fromAdvance ? "FROM_ADVANCE" : e.unpaid ? "UNPAID" : e.paidAmount !== undefined && e.paidAmount < e.amount ? "PARTLY" : "PAID";
export const VENDOR_STATUS_LABELS: Record<VendorStatus, string> = { PAID: "Paid", PARTLY: "Partly paid", UNPAID: "Unpaid", FROM_ADVANCE: "From advance", ADVANCE: "Advance" };
export const VENDOR_STATUS_TONE: Record<VendorStatus, "green" | "blue" | "amber" | "violet" | "slate"> = { PAID: "green", PARTLY: "blue", UNPAID: "amber", FROM_ADVANCE: "slate", ADVANCE: "violet" };

export interface Balance {
  billed: number;
  paid: number;
  /** billed − paid. Positive: payable. Negative: advance with them. */
  balance: number;
  /** Vendor entries marked unpaid. */
  unpaid: number;
  /** Vendor advance not yet used up by material. Negative = material taken beyond the advance. */
  advanceLeft: number;
  entries: number;
  lastDate?: string;
}

/** The contract entry of one contractor on one site, if any. */
export const contractOf = (ledger: LedgerEntry[], partyId: string, projectId: string) =>
  ledger.find((e) => e.partyType === "CONTRACTOR" && e.contract && e.partyId === partyId && e.projectId === projectId);

export function balanceOf(entries: LedgerEntry[]): Balance {
  const billed = sum(entries.filter((e) => e.kind === "BILL"), (e) => e.amount);
  const paid = sum(entries, paidOf);
  const unpaid = sum(entries, unpaidOf);
  return { billed, paid, balance: billed - paid, unpaid, advanceLeft: sum(entries, advanceOf), entries: entries.length, lastDate: entries.map((e) => e.date).sort().at(-1) };
}

/** One ledger per party per site. */
export interface Account extends Balance {
  partyType: PartyType;
  partyId: string;
  projectId: string;
}

export function accounts(data: DataState, filter: { partyType?: PartyType; partyId?: string; projectId?: string } = {}): Account[] {
  const groups = new Map<string, LedgerEntry[]>();
  for (const e of data.ledger) {
    if (filter.partyType && e.partyType !== filter.partyType) continue;
    if (filter.partyId && e.partyId !== filter.partyId) continue;
    if (filter.projectId && e.projectId !== filter.projectId) continue;
    const k = `${e.partyType}|${e.partyId}|${e.projectId}`;
    const g = groups.get(k);
    if (g) g.push(e);
    else groups.set(k, [e]);
  }
  return [...groups.entries()].map(([k, es]) => {
    const [partyType, partyId, projectId] = k.split("|") as [PartyType, string, string];
    return { partyType, partyId, projectId, ...balanceOf(es) };
  });
}

/** Payable = sum of positive balances; advance = sum of negative balances (as a positive number). */
export function dues(accs: Account[]) {
  return {
    payable: sum(accs.filter((a) => a.balance > 0), (a) => a.balance),
    advance: -sum(accs.filter((a) => a.balance < 0), (a) => a.balance),
  };
}

/** Totals for one party across all sites. */
export function partyTotals(data: DataState, partyType: PartyType, partyId: string) {
  const accs = accounts(data, { partyType, partyId });
  return { ...balanceOf(data.ledger.filter((e) => e.partyType === partyType && e.partyId === partyId)), sites: accs.length, ...dues(accs) };
}

export interface Financials {
  contractAmount: number;
  received: number;
  /** Contract amount not yet received from the client. */
  clientDue: number;
  vendorPaid: number;
  /** Vendor material not paid yet. */
  vendorUnpaid: number;
  /** Advance given to vendors and not used up yet. */
  vendorAdvanceLeft: number;
  contractorPaid: number;
  siteExpenses: number;
  totalExpenses: number;
  withdrawals: number;
  cash: number;
  contractorBilled: number;
  contractorPayable: number;
  contractorAdvance: number;
}

/** Company-wide figures, or one project's when projectId is given. */
export function financials(data: DataState, projectId?: string): Financials {
  const on = <T extends { projectId: string }>(rows: T[]) => (projectId ? rows.filter((r) => r.projectId === projectId) : rows);
  const ledger = on(data.ledger);
  const paid = (t: PartyType) => sum(ledger.filter((e) => e.partyType === t), paidOf);
  const billed = (t: PartyType) => sum(ledger.filter((e) => e.partyType === t && e.kind === "BILL"), (e) => e.amount);
  const contractAmount = sum(projectId ? data.projects.filter((p) => p.id === projectId) : data.projects, (p) => p.contractAmount);
  const received = sum(on(data.clientPayments), (c) => c.amount);
  const vendorPaid = paid("VENDOR");
  const contractorPaid = paid("CONTRACTOR");
  const siteExpenses = sum(on(data.expenses), (e) => e.amount);
  const withdrawals = sum(on(data.withdrawals), (w) => w.amount);
  const totalExpenses = vendorPaid + contractorPaid + siteExpenses + withdrawals;
  const c = dues(accounts(data, { partyType: "CONTRACTOR", projectId }));
  return {
    contractAmount,
    received,
    clientDue: Math.max(0, contractAmount - received),
    vendorPaid,
    vendorUnpaid: sum(ledger.filter((e) => e.partyType === "VENDOR"), unpaidOf),
    vendorAdvanceLeft: sum(ledger.filter((e) => e.partyType === "VENDOR"), advanceOf),
    contractorPaid,
    siteExpenses,
    totalExpenses,
    withdrawals,
    cash: received - totalExpenses,
    contractorBilled: billed("CONTRACTOR"),
    contractorPayable: c.payable,
    contractorAdvance: c.advance,
  };
}

export type CashKind = "CLIENT" | "VENDOR" | "CONTRACTOR" | "EXPENSE" | "WITHDRAWAL";

export const CASH_KIND_LABELS: Record<CashKind, string> = {
  CLIENT: "Client payment",
  VENDOR: "Vendor payment",
  CONTRACTOR: "Contractor payment",
  EXPENSE: "Site expense",
  WITHDRAWAL: "Partner withdrawal",
};

export interface CashRow {
  id: string;
  date: string;
  kind: CashKind;
  projectId: string;
  /** Who paid / who was paid. */
  party: string;
  partyHref?: string;
  description: string;
  inflow: number;
  outflow: number;
}

/** Every cash movement (money in and money out), newest first. Bills are not cash, so they are left out. */
export function cashBook(data: DataState, projectId?: string): CashRow[] {
  const on = <T extends { projectId: string }>(rows: T[]) => (projectId ? rows.filter((r) => r.projectId === projectId) : rows);
  const vendor = new Map(data.vendors.map((v) => [v.id, v.name]));
  const contractor = new Map(data.contractors.map((c) => [c.id, c.name]));
  const partner = new Map(data.partners.map((p) => [p.id, p.name]));
  const project = new Map(data.projects.map((p) => [p.id, p]));
  const rows: CashRow[] = [
    ...on(data.clientPayments).map((c) => ({ id: c.id, date: c.date, kind: "CLIENT" as const, projectId: c.projectId, party: project.get(c.projectId)?.clientName ?? "Client", description: c.note || "Payment received", inflow: c.amount, outflow: 0 })),
    ...on(data.ledger)
      .filter(isPaidOut)
      .map((e) => ({
        id: e.id,
        date: e.date,
        kind: e.partyType,
        projectId: e.projectId,
        party: (e.partyType === "VENDOR" ? vendor : contractor).get(e.partyId) ?? "",
        partyHref: `${e.partyType === "VENDOR" ? "/vendors" : "/contractors"}/${e.partyId}?site=${e.projectId}`,
        description: e.items?.length ? [e.items.map(itemLabel).join(", "), e.description].filter(Boolean).join(" · ") : e.advance ? `Advance · ${e.description}` : e.description,
        inflow: 0,
        outflow: paidOf(e),
      })),
    ...on(data.expenses).map((e) => ({ id: e.id, date: e.date, kind: "EXPENSE" as const, projectId: e.projectId, party: e.paidTo || e.category, description: e.items?.length ? [e.category, e.items.map(itemLabel).join(", "), e.description].filter(Boolean).join(" · ") : e.description, inflow: 0, outflow: e.amount })),
    ...on(data.withdrawals).map((w) => ({ id: w.id, date: w.date, kind: "WITHDRAWAL" as const, projectId: w.projectId, party: partner.get(w.partnerId) ?? "", description: w.note || "Withdrawal", inflow: 0, outflow: w.amount })),
  ];
  return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Money in vs money out per month (withdrawals left out), oldest first. */
export function monthlyCashFlow(data: DataState, lastMonth: string, count = 12) {
  const keys: string[] = [];
  let y = Number(lastMonth.slice(0, 4));
  let m = Number(lastMonth.slice(5, 7));
  for (let i = 0; i < count; i++) {
    keys.unshift(`${y}-${String(m).padStart(2, "0")}`);
    m--;
    if (m === 0) {
      m = 12;
      y--;
    }
  }
  const map = new Map(keys.map((k) => [k, { month: k, inflow: 0, outflow: 0 }]));
  for (const r of cashBook(data)) {
    if (r.kind === "WITHDRAWAL") continue;
    const b = map.get(r.date.slice(0, 7));
    if (!b) continue;
    b.inflow += r.inflow;
    b.outflow += r.outflow;
  }
  return [...map.values()];
}

/** Entries of one ledger, oldest first, with the running balance after each line. */
export function withRunningBalance(entries: LedgerEntry[]) {
  const sorted = [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.kind === b.kind ? 0 : a.kind === "BILL" ? -1 : 1));
  let bal = 0;
  return sorted.map((e) => {
    bal += e.kind === "BILL" ? e.amount : -e.amount;
    return { ...e, running: bal };
  });
}
