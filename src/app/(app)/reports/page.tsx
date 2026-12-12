"use client";

import { Suspense, useMemo, useState } from "react";
import { BookOpen, Building2, HandCoins, HardHat, Receipt, Truck, Wallet } from "lucide-react";
import { useExpenseCategories, useLookup, useStore } from "@/lib/store";
import { useTab } from "@/lib/use-tab";
import { todayIso } from "@/lib/dates";
import { accounts, CASH_KIND_LABELS, cashBook, financials, sum } from "@/lib/calculations";
import { formatDate, formatMoney, formatMoneyShort, PAYMENT_METHOD_LABELS, PROJECT_STATUS_LABELS } from "@/lib/format";
import type { PartyType } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardHeader, StatCard } from "@/components/ui/Card";
import { FilterSelect } from "@/components/ui/DataTable";
import { ALL_TIME, DateRangeFilter, inRange, resolveRange, type DateRange } from "@/components/ui/DateRangeFilter";
import { ReportTable, type ReportColumn } from "@/components/domain/ReportTable";
import { cn } from "@/lib/cn";

const REPORTS = [
  { value: "projects", label: "Project-wise", icon: Building2, description: "Hisaab of every project" },
  { value: "cashbook", label: "Cash book", icon: BookOpen, description: "Every rupee in and out" },
  { value: "vendors", label: "Vendor payments", icon: Truck, description: "Paid and unpaid per vendor per site" },
  { value: "contractors", label: "Contractor ledgers", icon: HardHat, description: "Bills, payments and balance per contractor per site" },
  { value: "payments", label: "Client payments", icon: Wallet, description: "Money received from clients" },
  { value: "expenses", label: "Site expenses", icon: Receipt, description: "Site expenses by category and project" },
  { value: "withdrawals", label: "Partner withdrawals", icon: HandCoins, description: "Withdrawals by partner and project" },
] as const;
type ReportKey = (typeof REPORTS)[number]["value"];
const KEYS = REPORTS.map((r) => r.value) as unknown as readonly ReportKey[];

const money = <T,>(header: string, f: (r: T) => number, rows: T[], opts: { total?: boolean; className?: (r: T) => string } = {}): ReportColumn<T> => {
  const s = sum(rows, f);
  return {
    header,
    align: "right",
    value: (r) => Math.round(f(r) * 100) / 100,
    render: (r) => <span className={opts.className?.(r)}>{formatMoney(f(r))}</span>,
    total: opts.total === false ? undefined : { display: formatMoney(s), raw: Math.round(s * 100) / 100 },
  };
};

function Reports() {
  const { data } = useStore();
  const lookup = useLookup();
  const categories = useExpenseCategories();
  const [report, setReport] = useTab<ReportKey>("projects", KEYS);
  const [projectId, setProjectId] = useState("");
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const [extra, setExtra] = useState("");
  const pName = (id: string) => lookup.project.get(id)?.name ?? "—";
  const meta = REPORTS.find((r) => r.value === report)!;
  const usesDates = !["projects", "vendors", "contractors"].includes(report);

  const { rows, columns, cards, extraFilter } = useMemo(() => {
    const inProject = (id: string) => !projectId || id === projectId;
    const dated = <T extends { date: string }>(r: T) => inRange(r.date, range);
    const ledgers = (type: PartyType) => {
      const parties = type === "VENDOR" ? lookup.vendor : lookup.contractor;
      const rows = accounts(data, { partyType: type, projectId: projectId || undefined })
        .filter((a) => !extra || a.partyId === extra)
        .sort((a, b) => (parties.get(a.partyId)?.name ?? "").localeCompare(parties.get(b.partyId)?.name ?? "") || pName(a.projectId).localeCompare(pName(b.projectId)));
      type R = (typeof rows)[number];
      return {
        rows,
        cards: (type === "VENDOR"
          ? [["Paid", sum(rows, (r) => r.paid)], ["Unpaid", sum(rows, (r) => r.unpaid)], ["Advance left", sum(rows, (r) => Math.max(0, r.advanceLeft))]]
          : [["Total bills", sum(rows, (r) => r.billed)], ["Total paid", sum(rows, (r) => r.paid)], ["Payable", sum(rows.filter((r) => r.balance > 0), (r) => r.balance)], ["Advance with them", -sum(rows.filter((r) => r.balance < 0), (r) => r.balance)]]) as [string, number][],
        extraFilter: (
          <FilterSelect label={type === "VENDOR" ? "Vendor" : "Contractor"} value={extra} onChange={setExtra}>
            <option value="">{type === "VENDOR" ? "All vendors" : "All contractors"}</option>
            {[...parties.values()].map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </FilterSelect>
        ),
        columns: [
          { header: type === "VENDOR" ? "Vendor" : "Contractor", value: (r: R) => parties.get(r.partyId)?.name, render: (r: R) => <span className="font-medium text-slate-900">{parties.get(r.partyId)?.name}<span className="block text-xs font-normal text-slate-500">{parties.get(r.partyId)?.work}</span></span> },
          { header: "Site", value: (r: R) => pName(r.projectId) },
          ...(type === "VENDOR"
            ? [{ header: "Entries", value: (r: R) => r.entries, align: "right" as const }, money<R>("Paid", (r) => r.paid, rows), money<R>("Unpaid", (r) => r.unpaid, rows, { className: (r) => (r.unpaid ? "font-semibold text-amber-700" : "text-slate-400") }), money<R>("Advance left", (r) => Math.max(0, r.advanceLeft), rows, { className: (r) => (r.advanceLeft > 0 ? "font-semibold text-violet-700" : "text-slate-400") })]
            : [
                money<R>("Bills", (r) => r.billed, rows),
                money<R>("Paid", (r) => r.paid, rows),
                money<R>("Balance", (r) => r.balance, rows, { className: (r) => (r.balance > 0 ? "font-semibold text-amber-700" : r.balance < 0 ? "font-semibold text-blue-700" : "text-slate-400") }),
              ]),
          { header: "Last entry", value: (r: R) => formatDate(r.lastDate), render: (r: R) => <span className="whitespace-nowrap">{formatDate(r.lastDate)}</span> },
        ] as ReportColumn<R>[],
      };
    };

    switch (report) {
      case "projects": {
        const rows = data.projects.filter((p) => inProject(p.id) && (!extra || p.status === extra)).map((p) => ({ p, f: financials(data, p.id) }));
        type R = (typeof rows)[number];
        return {
          rows,
          cards: [["Contract amount", sum(rows, (r) => r.p.contractAmount)], ["Received", sum(rows, (r) => r.f.received)], ["Total expenses", sum(rows, (r) => r.f.totalExpenses)], ["Cash in hand", sum(rows, (r) => r.f.cash)]] as [string, number][],
          extraFilter: (
            <FilterSelect label="Status" value={extra} onChange={setExtra}>
              <option value="">All statuses</option>
              {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </FilterSelect>
          ),
          columns: [
            { header: "Project", value: (r: R) => `${r.p.code} ${r.p.name}`, render: (r: R) => <span className="font-medium text-slate-900">{r.p.name}<span className="block text-xs font-normal text-slate-500">{r.p.code} · {PROJECT_STATUS_LABELS[r.p.status]}</span></span> },
            money<R>("Contract", (r) => r.p.contractAmount, rows),
            money<R>("Received", (r) => r.f.received, rows),
            money<R>("To receive", (r) => r.f.clientDue, rows),
            money<R>("Vendor payments", (r) => r.f.vendorPaid, rows),
            money<R>("Vendors unpaid", (r) => r.f.vendorUnpaid, rows),
            money<R>("Contractor payments", (r) => r.f.contractorPaid, rows),
            money<R>("Site expenses", (r) => r.f.siteExpenses, rows),
            money<R>("Total expenses", (r) => r.f.totalExpenses, rows),
            money<R>("Withdrawals", (r) => r.f.withdrawals, rows),
            money<R>("Cash in hand", (r) => r.f.cash, rows, { className: (r) => (r.f.cash < 0 ? "font-semibold text-red-700" : "font-semibold") }),
            money<R>("Owed to contractors", (r) => r.f.contractorPayable, rows),
          ] as ReportColumn<R>[],
        };
      }
      case "cashbook": {
        const rows = cashBook(data).filter((e) => inProject(e.projectId) && dated(e) && (!extra || e.kind === extra));
        type R = (typeof rows)[number];
        return {
          rows,
          cards: [["Money in", sum(rows, (r) => r.inflow)], ["Money out", sum(rows, (r) => r.outflow)], ["Net", sum(rows, (r) => r.inflow - r.outflow)]] as [string, number][],
          extraFilter: (
            <FilterSelect label="Type" value={extra} onChange={setExtra}>
              <option value="">All types</option>
              {Object.entries(CASH_KIND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </FilterSelect>
          ),
          columns: [
            { header: "Date", value: (r: R) => formatDate(r.date) },
            { header: "Type", value: (r: R) => CASH_KIND_LABELS[r.kind] },
            { header: "Name", value: (r: R) => r.party },
            { header: "Description", value: (r: R) => r.description },
            { header: "Project", value: (r: R) => pName(r.projectId) },
            money<R>("Money in", (r) => r.inflow, rows, { className: (r) => (r.inflow ? "text-emerald-700" : "text-slate-300") }),
            money<R>("Money out", (r) => r.outflow, rows, { className: (r) => (r.outflow ? "" : "text-slate-300") }),
          ] as ReportColumn<R>[],
        };
      }
      case "vendors":
        return ledgers("VENDOR");
      case "contractors":
        return ledgers("CONTRACTOR");
      case "payments": {
        const rows = data.clientPayments.filter((c) => inProject(c.projectId) && dated(c) && (!extra || c.method === extra));
        type R = (typeof rows)[number];
        return {
          rows,
          cards: [["Total received", sum(rows, (r) => r.amount)], ...Object.entries(PAYMENT_METHOD_LABELS).map(([k, l]) => [l, sum(rows.filter((r) => r.method === k), (r) => r.amount)])] as [string, number][],
          extraFilter: (
            <FilterSelect label="Method" value={extra} onChange={setExtra}>
              <option value="">All methods</option>
              {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </FilterSelect>
          ),
          columns: [
            { header: "Date", value: (r: R) => formatDate(r.date) },
            { header: "Project", value: (r: R) => pName(r.projectId) },
            { header: "Client", value: (r: R) => lookup.project.get(r.projectId)?.clientName },
            { header: "Method", value: (r: R) => PAYMENT_METHOD_LABELS[r.method] },
            { header: "Reference", value: (r: R) => r.reference ?? "" },
            { header: "Note", value: (r: R) => r.note ?? "" },
            money<R>("Amount", (r) => r.amount, rows),
          ] as ReportColumn<R>[],
        };
      }
      case "expenses": {
        const rows = data.expenses.filter((e) => inProject(e.projectId) && dated(e) && (!extra || e.category === extra));
        type R = (typeof rows)[number];
        const top = categories.map((c) => [c, sum(rows.filter((r) => r.category === c), (r) => r.amount)] as [string, number]).sort((a, b) => b[1] - a[1]).slice(0, 3);
        return {
          rows,
          cards: [["Total site expenses", sum(rows, (r) => r.amount)], ...top] as [string, number][],
          extraFilter: (
            <FilterSelect label="Category" value={extra} onChange={setExtra}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </FilterSelect>
          ),
          columns: [
            { header: "Date", value: (r: R) => formatDate(r.date) },
            { header: "Project", value: (r: R) => pName(r.projectId) },
            { header: "Category", value: (r: R) => r.category },
            { header: "Description", value: (r: R) => r.description },
            { header: "Paid to", value: (r: R) => r.paidTo ?? "" },
            money<R>("Amount", (r) => r.amount, rows),
          ] as ReportColumn<R>[],
        };
      }
      case "withdrawals": {
        const rows = data.withdrawals.filter((w) => inProject(w.projectId) && dated(w) && (!extra || w.partnerId === extra));
        type R = (typeof rows)[number];
        return {
          rows,
          cards: [["Total", sum(rows, (r) => r.amount)], ...data.partners.map((p) => [p.name, sum(rows.filter((r) => r.partnerId === p.id), (r) => r.amount)])] as [string, number][],
          extraFilter: (
            <FilterSelect label="Partner" value={extra} onChange={setExtra}>
              <option value="">All partners</option>
              {data.partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </FilterSelect>
          ),
          columns: [
            { header: "Date", value: (r: R) => formatDate(r.date) },
            { header: "Partner", value: (r: R) => lookup.partner.get(r.partnerId)?.name },
            { header: "Project", value: (r: R) => pName(r.projectId) },
            { header: "Taken as", value: (r: R) => PAYMENT_METHOD_LABELS[r.method] },
            { header: "Note", value: (r: R) => r.note ?? "" },
            money<R>("Amount", (r) => r.amount, rows),
          ] as ReportColumn<R>[],
        };
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report, data, projectId, range, extra, lookup, categories]);

  const r = resolveRange(range);
  const subtitle = [projectId ? pName(projectId) : "All projects", usesDates ? (r.from ? `${formatDate(r.from)} to ${formatDate(r.to ?? todayIso())}` : "All dates") : `As of ${formatDate(todayIso())}`].join(" · ");

  return (
    <>
      <PageHeader title="Reports" description="Filter, export to Excel or print as PDF" />
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <nav className="no-print -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0" aria-label="Reports">
          {REPORTS.map((x) => (
            <button
              key={x.value}
              type="button"
              onClick={() => {
                setReport(x.value);
                setExtra("");
              }}
              aria-current={report === x.value ? "page" : undefined}
              className={cn("flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium", report === x.value ? "bg-brand-800 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 lg:bg-transparent lg:ring-0")}
            >
              <x.icon className="size-4 shrink-0" /> {x.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0 space-y-4">
          <div className="no-print flex flex-wrap items-center gap-2">
            <FilterSelect label="Project" value={projectId} onChange={setProjectId}>
              <option value="">All projects</option>
              {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </FilterSelect>
            {extraFilter}
            {usesDates && <DateRangeFilter value={range} onChange={setRange} />}
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {cards.map(([label, value]) => <StatCard key={label} label={label} value={formatMoneyShort(value)} hint={formatMoney(value)} />)}
          </div>
          <Card>
            <CardHeader title={`${meta.label} report`} description={`${meta.description} · ${subtitle}`} />
            <ReportTable title={`${meta.label} report`} subtitle={subtitle} filename={`rohan-${report}-${todayIso()}`} rows={rows as never[]} columns={columns as ReportColumn<never>[]} />
          </Card>
        </div>
      </div>
    </>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Reports />
    </Suspense>
  );
}
