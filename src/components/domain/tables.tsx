"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { useExpenseCategories, useLookup, useStore } from "@/lib/store";
import { accounts, CASH_KIND_LABELS, cashBook, financials, sum, withRunningBalance, type CashKind, paidOf, unpaidOf, vendorStatus, advanceOf, VENDOR_STATUS_LABELS, VENDOR_STATUS_TONE, type VendorStatus } from "@/lib/calculations";
import { contractRateLabel, formatDate, formatMoney, formatQty, PARTY_LABELS, PAYMENT_METHOD_LABELS, itemAmount, qtyInRateUnit } from "@/lib/format";
import { MARKET_PURCHASE } from "@/lib/mock-data";
import type { ClientPayment, Expense, LedgerEntry, PartyType, Withdrawal } from "@/lib/types";
import { DataTable, FilterSelect, type Column } from "@/components/ui/DataTable";
import { DateRangeFilter, ALL_TIME, inRange, type DateRange } from "@/components/ui/DateRangeFilter";
import { Badge, ProjectStatusBadge } from "@/components/ui/Badge";
import { AttachmentChip } from "@/components/ui/FileDrop";
import { RowActions } from "./RowActions";
import { ClientPaymentForm, ContractForm, ExpenseForm, LedgerEntryForm, WithdrawalForm } from "@/components/forms/forms";
import { cn } from "@/lib/cn";

const money = (n: number) => formatMoney(n);
const dateCol = <T extends { date: string }>(): Column<T> => ({ key: "date", header: "Date", sortValue: (r) => r.date, render: (r) => <span className="whitespace-nowrap">{formatDate(r.date)}</span> });

function ProjectCell({ projectId }: { projectId: string }) {
  const p = useLookup().project.get(projectId);
  if (!p) return <span className="text-slate-400">—</span>;
  return (
    <Link href={`/projects/${p.id}`} onClick={(e) => e.stopPropagation()} className="block min-w-36 hover:underline">
      <span className="font-medium text-slate-800">{p.name}</span>
      <span className="block text-xs text-slate-500">{p.code}</span>
    </Link>
  );
}

/** Balance shown as payable (amber) or advance (blue). */
export function BalanceText({ value, className }: { value: number; className?: string }) {
  if (Math.abs(value) < 0.5) return <span className={cn("text-slate-400", className)}>Settled</span>;
  if (value > 0) return <span className={cn("font-semibold text-amber-700", className)}>{money(value)}</span>;
  return (
    <span className={cn("font-semibold text-blue-700", className)}>
      {money(-value)} <span className="text-xs font-normal">adv.</span>
    </span>
  );
}

// --------------------------------------------------------------- projects

export function useProjectRows() {
  const { data } = useStore();
  return useMemo(() => data.projects.map((p) => ({ ...p, f: financials(data, p.id) })), [data]);
}

type ProjectRow = ReturnType<typeof useProjectRows>[number];

export function ProjectsTable({ rows, toolbar, search = true }: { rows: ProjectRow[]; toolbar?: ReactNode; search?: boolean }) {
  const router = useRouter();
  const columns: Column<ProjectRow>[] = [
    {
      key: "name",
      header: "Project",
      sortValue: (r) => r.name,
      render: (r) => (
        <div className="min-w-44">
          <span className="font-medium text-brand-700">{r.name}</span>
          <span className="block text-xs text-slate-500">{r.code} · {r.clientName}</span>
        </div>
      ),
    },
    { key: "status", header: "Status", sortValue: (r) => r.status, render: (r) => <ProjectStatusBadge status={r.status} /> },
    { key: "contract", header: "Contract", align: "right", sortValue: (r) => r.contractAmount, render: (r) => money(r.contractAmount) },
    { key: "received", header: "Received", align: "right", sortValue: (r) => r.f.received, render: (r) => money(r.f.received) },
    { key: "spent", header: "Expenses", align: "right", sortValue: (r) => r.f.totalExpenses, render: (r) => money(r.f.totalExpenses) },
    { key: "cash", header: "Cash in hand", align: "right", sortValue: (r) => r.f.cash, render: (r) => <span className={cn("font-semibold", r.f.cash < 0 ? "text-red-700" : "text-slate-900")}>{money(r.f.cash)}</span> },
    { key: "payable", header: "Owed to contractors", align: "right", sortValue: (r) => r.f.contractorPayable, render: (r) => <BalanceText value={r.f.contractorPayable} /> },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      onRowClick={(r) => router.push(`/projects/${r.id}`)}
      searchText={search ? (r) => `${r.name} ${r.code} ${r.clientName} ${r.location}` : undefined}
      searchPlaceholder="Search project, code, client…"
      toolbar={toolbar}
      initialSort={{ key: "name", dir: "asc" }}
      hidePagination={rows.length <= 10}
      footer={(rs) => (
        <tr>
          <td className="px-4 py-3" colSpan={2}>Total ({rs.length})</td>
          <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.contractAmount))}</td>
          <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.f.received))}</td>
          <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.f.totalExpenses))}</td>
          <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.f.cash))}</td>
          <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.f.contractorPayable))}</td>
        </tr>
      )}
    />
  );
}

// -------------------------------------------------------- client payments

export function ClientPaymentsTable({ projectId }: { projectId?: string }) {
  const { data, remove } = useStore();
  const [edit, setEdit] = useState<ClientPayment>();
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const [method, setMethod] = useState("");
  const lookup = useLookup();
  const rows = data.clientPayments.filter((c) => (!projectId || c.projectId === projectId) && inRange(c.date, range) && (!method || c.method === method));
  const columns: Column<ClientPayment>[] = [
    dateCol(),
    ...(projectId ? [] : [{ key: "project", header: "Project", sortValue: (r: ClientPayment) => lookup.project.get(r.projectId)?.name ?? "", render: (r: ClientPayment) => <ProjectCell projectId={r.projectId} /> }]),
    { key: "note", header: "Details", render: (r) => <span>{r.note || "Payment"}<span className="block text-xs text-slate-500">{lookup.project.get(r.projectId)?.clientName}</span></span> },
    { key: "method", header: "Method", render: (r) => <span>{PAYMENT_METHOD_LABELS[r.method]}{r.reference && <span className="block text-xs text-slate-500">{r.reference}</span>}</span> },
    { key: "amount", header: "Amount", align: "right", sortValue: (r) => r.amount, render: (r) => <span className="font-semibold text-emerald-700">{money(r.amount)}</span> },
    { key: "actions", header: <span className="sr-only">Actions</span>, render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => remove("clientPayments", r.id)} deleteTitle="Delete this payment?" /> },
  ];
  return (
    <>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        initialSort={{ key: "date", dir: "desc" }}
        searchText={(r) => `${lookup.project.get(r.projectId)?.name} ${lookup.project.get(r.projectId)?.clientName} ${r.note ?? ""} ${r.reference ?? ""}`}
        searchPlaceholder="Search client, note, reference…"
        emptyTitle="No client payments"
        toolbar={
          <>
            <DateRangeFilter value={range} onChange={setRange} />
            <FilterSelect label="Method" value={method} onChange={setMethod}>
              <option value="">All methods</option>
              {Object.entries(PAYMENT_METHOD_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </FilterSelect>
          </>
        }
        footer={(rs) => (
          <tr>
            <td className="px-4 py-3" colSpan={projectId ? 3 : 4}>Total ({rs.length})</td>
            <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.amount))}</td>
            <td />
          </tr>
        )}
      />
      {edit && <ClientPaymentForm payment={edit} onClose={() => setEdit(undefined)} />}
    </>
  );
}

// ------------------------------------------------------------- ledgers

/**
 * Ledger lines. With both partyId and projectId set this is one site's
 * ledger and shows a running balance; otherwise it lists entries with their
 * party / site.
 */
export function LedgerTable({ type, partyId, projectId }: { type: PartyType; partyId?: string; projectId?: string }) {
  const { data, remove } = useStore();
  const lookup = useLookup();
  const [edit, setEdit] = useState<LedgerEntry>();
  const [kind, setKind] = useState("");
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const L = PARTY_LABELS[type];
  const isVendor = type === "VENDOR";
  const single = !isVendor && Boolean(partyId && projectId);
  const parties = isVendor ? lookup.vendor : lookup.contractor;

  const rows = useMemo(() => {
    const es = data.ledger.filter((e) => e.partyType === type && (!partyId || e.partyId === partyId) && (!projectId || e.projectId === projectId));
    return withRunningBalance(es).filter((e) => (!kind || (isVendor ? (kind === "UNPAID" ? unpaidOf(e) > 0 : kind === "ADVANCE" ? Boolean(e.advance || e.fromAdvance) : vendorStatus(e) === "PAID") : e.kind === kind)) && inRange(e.date, range));
  }, [data.ledger, type, partyId, projectId, kind, range, isVendor]);
  type R = (typeof rows)[number];

  const columns: Column<R>[] = [
    { ...dateCol<R>(), sortValue: undefined },
    ...(partyId ? [] : [{ key: "party", header: L.one, render: (r: R) => <Link href={`${L.path}/${r.partyId}?site=${r.projectId}`} className="font-medium text-brand-700 hover:underline">{parties.get(r.partyId)?.name}</Link> }]),
    ...(projectId ? [] : [{ key: "project", header: "Site", render: (r: R) => <ProjectCell projectId={r.projectId} /> }]),
    {
      key: "desc",
      header: isVendor ? "Material / note" : "Description",
      render: (r) => (
        <div className="min-w-40">
          {r.contract ? (
            <span className="block text-slate-800">
              <Badge tone="violet">Contract</Badge> <span className="font-medium">{r.description}</span>
              {r.rate ? <span className="mt-0.5 block text-xs text-slate-500">Rate: {contractRateLabel(r)}</span> : null}
              {r.notIncluded && <span className="mt-0.5 block text-xs text-slate-500">Not included: {r.notIncluded}</span>}
            </span>
          ) : r.items?.length ? (
            <ul className="space-y-0.5">
              {r.items.map((it, i) => (
                <li key={i} className="text-slate-800">
                  <span className="font-medium">{it.name}</span>
                  {it.size && <span className="text-slate-600"> {it.size}</span>}
                  <span className="text-slate-600"> · {formatQty(it.quantity)} {it.unit}</span>
                  <span className="text-xs text-slate-500"> × {money(it.rate)}/{it.rateUnit ?? it.unit}</span>
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-slate-800">{r.description}</span>
          )}
          {(r.billNo || (r.items?.length && r.description)) && <span className="block text-xs text-slate-500">{[r.billNo && `Bill # ${r.billNo}`, r.items?.length ? r.description : ""].filter(Boolean).join(" · ")}</span>}
          {r.kind === "PAYMENT" && r.method && !isVendor && <span className="block text-xs text-slate-500">{PAYMENT_METHOD_LABELS[r.method]}{r.reference ? ` · ${r.reference}` : ""}</span>}
        </div>
      ),
    },
    ...(isVendor
      ? [
          { key: "status", header: "Status", render: (r: R) => (r.unpaid ? <Badge tone="amber">Unpaid</Badge> : <span className="whitespace-nowrap"><Badge tone={VENDOR_STATUS_TONE[vendorStatus(r)]}>{VENDOR_STATUS_LABELS[vendorStatus(r)]}</Badge>{r.method && <span className="mt-0.5 block text-xs text-slate-500">{PAYMENT_METHOD_LABELS[r.method]}{r.reference ? ` · ${r.reference}` : ""}</span>}</span>) },
          { key: "paid", header: "Amount", align: "right" as const, render: (r: R) => (
            <span className={cn("block font-semibold", r.unpaid ? "text-amber-700" : "text-slate-900")}>
              {money(r.amount)}
              {vendorStatus(r) === "PARTLY" && (
                <span className="block text-xs font-normal">
                  <span className="text-emerald-700">Paid {money(paidOf(r))}</span>
                  <span className="block font-medium text-amber-700">Due {money(unpaidOf(r))}</span>
                </span>
              )}
            </span>
          ) },
        ]
      : [
          { key: "bill", header: "Bill", align: "right" as const, render: (r: R) => (r.kind === "BILL" ? money(r.amount) : <span className="text-slate-300">—</span>) },
          { key: "paid", header: "Paid", align: "right" as const, render: (r: R) => (r.kind === "PAYMENT" ? <span className="text-emerald-700">{money(r.amount)}</span> : <span className="text-slate-300">—</span>) },
        ]),
    ...(single ? [{ key: "running", header: "Balance", align: "right" as const, render: (r: R) => <BalanceText value={r.running} /> }] : []),
    { key: "actions", header: <span className="sr-only">Actions</span>, render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => remove("ledger", r.id)} deleteTitle={`Delete this ${r.contract ? "contract" : r.kind === "BILL" ? "bill" : "payment"}?`} /> },
  ];
  const lead = columns.length - (isVendor ? 2 : single ? 4 : 3);

  return (
    <>
      <DataTable
        rows={[...rows].reverse()}
        columns={columns}
        rowKey={(r) => r.id}
        pageSize={25}
        searchText={(r) => `${r.description} ${r.items?.map((i) => `${i.name} ${i.size ?? ""}`).join(" ") ?? ""} ${r.billNo ?? ""} ${r.reference ?? ""} ${parties.get(r.partyId)?.name ?? ""} ${lookup.project.get(r.projectId)?.name ?? ""}`}
        searchPlaceholder="Search item, description, bill no…"
        emptyTitle={isVendor ? "No payments yet" : "No ledger entries yet"}
        emptyDescription={isVendor ? "Add a payment to this vendor to start." : `Add a ${L.billLabel.toLowerCase()} or a payment to start this ledger.`}
        toolbar={
          <>
            {isVendor ? (
              <FilterSelect label="Status" value={kind} onChange={setKind}>
                <option value="">Paid & unpaid</option>
                <option value="PAID">Paid only</option>
                <option value="UNPAID">Unpaid / partly paid</option>
                <option value="ADVANCE">Advances</option>
              </FilterSelect>
            ) : (
              <FilterSelect label="Entry type" value={kind} onChange={setKind}>
                <option value="">Bills & payments</option>
                <option value="BILL">Bills only</option>
                <option value="PAYMENT">Payments only</option>
              </FilterSelect>
            )}
            <DateRangeFilter value={range} onChange={setRange} />
          </>
        }
        footer={(rs) => {
          const billed = sum(rs.filter((r) => r.kind === "BILL"), (r) => r.amount);
          const paid = sum(rs, paidOf);
          if (isVendor) {
            const unpaid = sum(rs, unpaidOf);
            const adv = sum(rs, advanceOf);
            return (
              <>
                <tr>
                  <td className="px-4 py-3" colSpan={lead}>Paid</td>
                  <td className="tabular px-4 py-3 text-right">{money(paid)}</td>
                  <td />
                </tr>
                <tr>
                  <td className="px-4 py-3" colSpan={lead}>Unpaid</td>
                  <td className="tabular px-4 py-3 text-right text-amber-700">{money(unpaid)}</td>
                  <td />
                </tr>
                {rs.some((r) => r.advance || r.fromAdvance) && (
                  <tr>
                    <td className="px-4 py-3" colSpan={lead}>Advance left with vendor</td>
                    <td className="tabular px-4 py-3 text-right text-violet-700">{money(adv)}</td>
                    <td />
                  </tr>
                )}
              </>
            );
          }
          return (
            <tr>
              <td className="px-4 py-3" colSpan={lead}>Total</td>
              <td className="tabular px-4 py-3 text-right">{money(billed)}</td>
              <td className="tabular px-4 py-3 text-right">{money(paid)}</td>
              {single && <td className="tabular px-4 py-3 text-right"><BalanceText value={billed - paid} /></td>}
              <td />
            </tr>
          );
        }}
      />
      {edit && (edit.contract ? <ContractForm partyId={edit.partyId} projectId={edit.projectId} onClose={() => setEdit(undefined)} /> : <LedgerEntryForm type={type} entry={edit} onClose={() => setEdit(undefined)} />)}
    </>
  );
}

/** One row per (party, site) ledger, with billed / paid / balance. */
export function AccountsTable({ type, partyId, projectId, onSelect }: { type: PartyType; partyId?: string; projectId?: string; onSelect?: (projectId: string) => void }) {
  const { data } = useStore();
  const lookup = useLookup();
  const router = useRouter();
  const L = PARTY_LABELS[type];
  const isVendor = type === "VENDOR";
  const parties = isVendor ? lookup.vendor : lookup.contractor;
  const rows = useMemo(() => accounts(data, { partyType: type, partyId, projectId }).map((a) => ({ ...a, key: `${a.partyId}-${a.projectId}` })), [data, type, partyId, projectId]);
  type R = (typeof rows)[number];
  const columns: Column<R>[] = [
    ...(partyId ? [] : [{ key: "party", header: L.one, sortValue: (r: R) => parties.get(r.partyId)?.name ?? "", render: (r: R) => <span className="font-medium text-brand-700">{parties.get(r.partyId)?.name}<span className="block text-xs font-normal text-slate-500">{parties.get(r.partyId)?.work}</span></span> }]),
    ...(projectId ? [] : [{ key: "project", header: "Site", sortValue: (r: R) => lookup.project.get(r.projectId)?.name ?? "", render: (r: R) => <span className="font-medium text-slate-800">{lookup.project.get(r.projectId)?.name}<span className="block text-xs font-normal text-slate-500">{lookup.project.get(r.projectId)?.code}</span></span> }]),
    ...(isVendor
      ? [
          { key: "entries", header: "Entries", align: "right" as const, sortValue: (r: R) => r.entries, render: (r: R) => r.entries },
          { key: "paid", header: "Paid", align: "right" as const, sortValue: (r: R) => r.paid, render: (r: R) => <span className="font-semibold">{money(r.paid)}</span> },
          { key: "unpaid", header: "Unpaid", align: "right" as const, sortValue: (r: R) => r.unpaid, render: (r: R) => (r.unpaid ? <span className="font-semibold text-amber-700">{money(r.unpaid)}</span> : <span className="text-slate-400">{money(0)}</span>) },
        ]
      : [
          { key: "billed", header: "Total bills", align: "right" as const, sortValue: (r: R) => r.billed, render: (r: R) => money(r.billed) },
          { key: "paid", header: "Total paid", align: "right" as const, sortValue: (r: R) => r.paid, render: (r: R) => money(r.paid) },
          { key: "balance", header: "Balance", align: "right" as const, sortValue: (r: R) => r.balance, render: (r: R) => <BalanceText value={r.balance} /> },
        ]),
    { key: "last", header: isVendor ? "Last payment" : "Last entry", sortValue: (r) => r.lastDate ?? "", render: (r) => <span className="whitespace-nowrap text-slate-500">{formatDate(r.lastDate)}</span> },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(r) => r.key}
      initialSort={{ key: isVendor ? "paid" : "balance", dir: "desc" }}
      onRowClick={(r) => (onSelect ? onSelect(r.projectId) : router.push(`${L.path}/${r.partyId}?site=${r.projectId}`))}
      hidePagination={rows.length <= 10}
      emptyTitle={`No ${L.one.toLowerCase()} ledgers yet`}
      footer={(rs) => isVendor ? (
        <tr>
          <td className="px-4 py-3" colSpan={columns.length - 4}>Total</td>
          <td className="tabular px-4 py-3 text-right">{sum(rs, (r) => r.entries)}</td>
          <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.paid))}</td>
          <td className="tabular px-4 py-3 text-right text-amber-700">{money(sum(rs, (r) => r.unpaid))}</td>
          <td />
        </tr>
      ) : (
        <tr>
          <td className="px-4 py-3" colSpan={columns.length - 4}>Total</td>
          <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.billed))}</td>
          <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.paid))}</td>
          <td className="tabular px-4 py-3 text-right"><BalanceText value={sum(rs, (r) => r.balance)} /></td>
          <td />
        </tr>
      )}
    />
  );
}

// ---------------------------------------------------------------- expenses

export function ExpensesTable({ projectId }: { projectId?: string }) {
  const categories = useExpenseCategories();
  const { data, remove } = useStore();
  const lookup = useLookup();
  const [edit, setEdit] = useState<Expense>();
  const [category, setCategory] = useState("");
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const [project, setProject] = useState("");
  const rows = data.expenses.filter((e) => (!projectId || e.projectId === projectId) && (!project || e.projectId === project) && (!category || e.category === category) && inRange(e.date, range));
  const columns: Column<Expense>[] = [
    dateCol(),
    ...(projectId ? [] : [{ key: "project", header: "Project", sortValue: (r: Expense) => lookup.project.get(r.projectId)?.name ?? "", render: (r: Expense) => <ProjectCell projectId={r.projectId} /> }]),
    { key: "category", header: "Category", sortValue: (r) => r.category, render: (r) => <Badge tone={r.category === "Miscellaneous" ? "violet" : r.category === "Market purchase" ? "blue" : "slate"}>{r.category}</Badge> },
    {
      key: "desc",
      header: "Description",
      render: (r) => (
        <span className="block min-w-40">
          {r.items?.length ? (
            r.items.map((it, i) => (
              <span key={i} className="block text-slate-800">
                <span className="font-medium">{it.name}</span>
                {it.size && <span className="text-slate-600"> {it.size}</span>}
                <span className="text-slate-600"> · {formatQty(it.quantity)} {it.unit}</span>
                <span className="text-xs text-slate-500"> × {money(it.rate)}/{it.rateUnit ?? it.unit}</span>
              </span>
            ))
          ) : (
            r.description
          )}
          {r.items?.length && r.description ? <span className="block text-xs text-slate-500">{r.description}</span> : null}
          {r.paidTo && <span className="block text-xs text-slate-500">{r.items?.length ? "From" : "Paid to"} {r.paidTo}</span>}
        </span>
      ),
    },
    { key: "receipt", header: "Receipt", render: (r) => <AttachmentChip file={r.receipt} /> },
    { key: "amount", header: "Amount", align: "right", sortValue: (r) => r.amount, render: (r) => <span className="font-semibold">{money(r.amount)}</span> },
    { key: "actions", header: <span className="sr-only">Actions</span>, render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => remove("expenses", r.id)} deleteTitle="Delete this expense?" /> },
  ];
  return (
    <>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        initialSort={{ key: "date", dir: "desc" }}
        searchText={(r) => `${r.description} ${r.paidTo ?? ""} ${r.category} ${r.items?.map((i) => `${i.name} ${i.size ?? ""}`).join(" ") ?? ""}`}
        searchPlaceholder="Search description, paid to…"
        emptyTitle="No expenses"
        toolbar={
          <>
            {!projectId && (
              <FilterSelect label="Project" value={project} onChange={setProject}>
                <option value="">All projects</option>
                {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </FilterSelect>
            )}
            <FilterSelect label="Category" value={category} onChange={setCategory}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </FilterSelect>
            <DateRangeFilter value={range} onChange={setRange} />
          </>
        }
        footer={(rs) => (
          <tr>
            <td className="px-4 py-3" colSpan={projectId ? 4 : 5}>Total ({rs.length})</td>
            <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.amount))}</td>
            <td />
          </tr>
        )}
      />
      {edit && <ExpenseForm expense={edit} onClose={() => setEdit(undefined)} />}
    </>
  );
}

// ------------------------------------------------------------- withdrawals

export function WithdrawalsTable({ projectId, partnerId }: { projectId?: string; partnerId?: string }) {
  const { data, remove } = useStore();
  const lookup = useLookup();
  const [edit, setEdit] = useState<Withdrawal>();
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const rows = data.withdrawals.filter((w) => (!projectId || w.projectId === projectId) && (!partnerId || w.partnerId === partnerId) && inRange(w.date, range));
  const columns: Column<Withdrawal>[] = [
    dateCol(),
    ...(partnerId ? [] : [{ key: "partner", header: "Partner", sortValue: (r: Withdrawal) => lookup.partner.get(r.partnerId)?.name ?? "", render: (r: Withdrawal) => <span className="font-medium text-slate-800">{lookup.partner.get(r.partnerId)?.name}</span> }]),
    ...(projectId ? [] : [{ key: "project", header: "From project", render: (r: Withdrawal) => <ProjectCell projectId={r.projectId} /> }]),
    { key: "note", header: "Note", render: (r) => <span>{r.note || "—"}<span className="block text-xs text-slate-500">{PAYMENT_METHOD_LABELS[r.method]}</span></span> },
    { key: "amount", header: "Amount", align: "right", sortValue: (r) => r.amount, render: (r) => <span className="font-semibold">{money(r.amount)}</span> },
    { key: "actions", header: <span className="sr-only">Actions</span>, render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => remove("withdrawals", r.id)} deleteTitle="Delete this withdrawal?" /> },
  ];
  return (
    <>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        initialSort={{ key: "date", dir: "desc" }}
        emptyTitle="No withdrawals"
        toolbar={<DateRangeFilter value={range} onChange={setRange} />}
        footer={(rs) => (
          <tr>
            <td className="px-4 py-3" colSpan={columns.length - 2}>Total ({rs.length})</td>
            <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.amount))}</td>
            <td />
          </tr>
        )}
      />
      {edit && <WithdrawalForm withdrawal={edit} onClose={() => setEdit(undefined)} />}
    </>
  );
}

// --------------------------------------------------------------- cash book

const KIND_TONE: Record<CashKind, "green" | "blue" | "amber" | "slate" | "violet"> = { CLIENT: "green", VENDOR: "blue", CONTRACTOR: "amber", EXPENSE: "slate", WITHDRAWAL: "violet" };

export function CashBookTable({ projectId, limit }: { projectId?: string; limit?: number }) {
  const { data } = useStore();
  const lookup = useLookup();
  const [kind, setKind] = useState("");
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const all = useMemo(() => cashBook(data, projectId), [data, projectId]);
  const rows = limit ? all.slice(0, limit) : all.filter((r) => (!kind || r.kind === kind) && inRange(r.date, range));
  type R = (typeof rows)[number];
  const compact: Column<R>[] = [
    { key: "date", header: "Date", render: (r) => <span className="whitespace-nowrap">{formatDate(r.date)}</span> },
    {
      key: "what",
      header: "Details",
      render: (r) => (
        <div className="min-w-40">
          <span className="font-medium text-slate-800">{r.party}</span>
          <span className="block text-xs text-slate-500">{CASH_KIND_LABELS[r.kind]} · {lookup.project.get(r.projectId)?.name}</span>
        </div>
      ),
    },
    { key: "amount", header: "Amount", align: "right", render: (r) => (r.inflow ? <span className="font-semibold text-emerald-700">+{money(r.inflow)}</span> : <span className="font-medium text-slate-900">−{money(r.outflow)}</span>) },
  ];
  const columns: Column<R>[] = limit ? compact : [
    { key: "date", header: "Date", sortValue: (r) => r.date, render: (r) => <span className="whitespace-nowrap">{formatDate(r.date)}</span> },
    {
      key: "what",
      header: "Details",
      render: (r) => (
        <div className="min-w-44">
          <span className="font-medium text-slate-800">{r.partyHref ? <Link href={r.partyHref} className="hover:underline">{r.party}</Link> : r.party}</span>
          <span className="block text-xs text-slate-500">{r.description}</span>
        </div>
      ),
    },
    ...(projectId ? [] : [{ key: "project", header: "Project", render: (r: R) => <ProjectCell projectId={r.projectId} /> }]),
    { key: "kind", header: "Type", render: (r) => <Badge tone={KIND_TONE[r.kind]}>{CASH_KIND_LABELS[r.kind]}</Badge> },
    { key: "in", header: "Money in", align: "right", render: (r) => (r.inflow ? <span className="font-medium text-emerald-700">{money(r.inflow)}</span> : <span className="text-slate-300">—</span>) },
    { key: "out", header: "Money out", align: "right", render: (r) => (r.outflow ? <span className="font-medium text-slate-900">{money(r.outflow)}</span> : <span className="text-slate-300">—</span>) },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      pageSize={limit ?? 25}
      hidePagination={Boolean(limit)}
      initialSort={limit ? undefined : { key: "date", dir: "desc" }}
      searchText={limit ? undefined : (r) => `${r.party} ${r.description}`}
      searchPlaceholder="Search name, description…"
      toolbar={
        limit ? undefined : (
          <>
            <FilterSelect label="Type" value={kind} onChange={setKind}>
              <option value="">All types</option>
              {Object.entries(CASH_KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </FilterSelect>
            <DateRangeFilter value={range} onChange={setRange} />
          </>
        )
      }
      footer={
        limit
          ? undefined
          : (rs) => (
              <tr>
                <td className="px-4 py-3" colSpan={projectId ? 3 : 4}>Net: {money(sum(rs, (r) => r.inflow - r.outflow))}</td>
                <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.inflow))}</td>
                <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.outflow))}</td>
              </tr>
            )
      }
    />
  );
}

// ------------------------------------------------------ material received

/** Total quantity of each item received (from vendor payments), e.g. Steel 12mm: 7.5 Ton. */
export function MaterialSummary({ partyId, projectId, withMarket }: { partyId?: string; projectId?: string; withMarket?: boolean }) {
  const { data } = useStore();
  const lookup = useLookup();
  const rows = useMemo(() => {
    const map = new Map<string, { key: string; name: string; size?: string; unit: string; quantity: number; amount: number; rateQty: number; rateUnit: string; bills: number; vendors: Set<string> }>();
    const sources = [
      ...data.ledger.filter((e) => e.partyType === "VENDOR" && (!partyId || e.partyId === partyId)).map((e) => ({ projectId: e.projectId, items: e.items, from: lookup.vendor.get(e.partyId)?.name ?? "" })),
      ...(withMarket && !partyId ? data.expenses.filter((e) => e.category === MARKET_PURCHASE).map((e) => ({ projectId: e.projectId, items: e.items, from: "Market" })) : []),
    ];
    for (const e of sources) {
      if (!e.items) continue;
      if (projectId && e.projectId !== projectId) continue;
      for (const it of e.items) {
        const key = `${it.name.toLowerCase()}|${(it.size ?? "").toLowerCase()}|${it.unit}`;
        const row = map.get(key) ?? { key, name: it.name, size: it.size, unit: it.unit, quantity: 0, amount: 0, rateQty: 0, rateUnit: it.unit, bills: 0, vendors: new Set<string>() };
        row.quantity += it.quantity;
        row.amount += itemAmount(it);
        row.rateQty += qtyInRateUnit(it);
        row.rateUnit = it.rateUnit ?? it.unit;
        row.bills += 1;
        row.vendors.add(e.from);
        map.set(key, row);
      }
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name) || (a.size ?? "").localeCompare(b.size ?? ""));
  }, [data.ledger, data.expenses, partyId, projectId, withMarket, lookup]);
  type R = (typeof rows)[number];
  const columns: Column<R>[] = [
    { key: "name", header: "Item", sortValue: (r) => r.name, render: (r) => <span className="font-medium text-slate-900">{r.name}{r.size && <span className="block text-xs font-normal text-slate-500">{r.size}</span>}</span> },
    ...(partyId ? [] : [{ key: "vendors", header: withMarket ? "From" : "Vendors", render: (r: R) => <span className="text-slate-600">{[...r.vendors].join(", ")}</span> }]),
    { key: "qty", header: "Total received", align: "right", sortValue: (r) => r.quantity, render: (r) => <span className="font-semibold">{formatQty(r.quantity)} {r.unit}</span> },
    { key: "rate", header: "Avg. rate", align: "right", render: (r) => <span className="whitespace-nowrap">{money(r.rateQty ? r.amount / r.rateQty : 0)}/{r.rateUnit}</span> },
    { key: "amount", header: "Amount", align: "right", sortValue: (r) => r.amount, render: (r) => money(r.amount) },
    { key: "bills", header: "Entries", align: "center", render: (r) => r.bills },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(r) => r.key}
      hidePagination={rows.length <= 10}
      emptyTitle="No material received yet"
      emptyDescription={withMarket ? "Material entries with items will be totalled here." : "Vendor entries with material items will be totalled here."}
      footer={(rs) => (
        <tr>
          <td className="px-4 py-3" colSpan={columns.length - 3}>Total</td>
          <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.amount))}</td>
          <td />
        </tr>
      )}
    />
  );
}

// ------------------------------------------------------------- material list

type MaterialRow = { id: string; date: string; projectId: string; source: "VENDOR" | "MARKET"; from: string; fromHref?: string; items?: LedgerEntry["items"]; note: string; amount: number; status: VendorStatus; paid: number; entry?: LedgerEntry; expense?: Expense };

/** Every material entry, from vendors and from the market, newest first. */
export function MaterialTable({ projectId }: { projectId?: string }) {
  const { data, remove } = useStore();
  const lookup = useLookup();
  const [from, setFrom] = useState("");
  const [status, setStatus] = useState("");
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const [edit, setEdit] = useState<MaterialRow>();
  const rows = useMemo<MaterialRow[]>(() => {
    const vendorRows: MaterialRow[] = data.ledger
      .filter((e) => e.partyType === "VENDOR" && e.items?.length)
      .map((e) => ({ id: e.id, date: e.date, projectId: e.projectId, source: "VENDOR", from: lookup.vendor.get(e.partyId)?.name ?? "", fromHref: `/vendors/${e.partyId}?site=${e.projectId}`, items: e.items, note: [e.billNo && `Bill # ${e.billNo}`, e.description].filter(Boolean).join(" · "), amount: e.amount, status: vendorStatus(e), paid: e.fromAdvance ? e.amount : paidOf(e), entry: e }));
    const marketRows: MaterialRow[] = data.expenses
      .filter((e) => e.category === MARKET_PURCHASE)
      .map((e) => ({ id: e.id, date: e.date, projectId: e.projectId, source: "MARKET", from: e.paidTo || "Market", items: e.items, note: e.description, amount: e.amount, status: "PAID", paid: e.amount, expense: e }));
    return [...vendorRows, ...marketRows].filter((r) => (!projectId || r.projectId === projectId) && (!from || r.source === from) && (!status || (status === "UNPAID" ? r.amount - r.paid > 0 : r.amount - r.paid <= 0)) && inRange(r.date, range));
  }, [data.ledger, data.expenses, lookup, projectId, from, status, range]);
  const columns: Column<MaterialRow>[] = [
    dateCol(),
    ...(projectId ? [] : [{ key: "project", header: "Site", sortValue: (r: MaterialRow) => lookup.project.get(r.projectId)?.name ?? "", render: (r: MaterialRow) => <ProjectCell projectId={r.projectId} /> }]),
    {
      key: "from",
      header: "From",
      sortValue: (r) => r.from,
      render: (r) => (
        <span className="block min-w-32">
          {r.fromHref ? <Link href={r.fromHref} className="font-medium text-brand-700 hover:underline">{r.from}</Link> : <span className="font-medium text-slate-800">{r.from}</span>}
          <span className="block text-xs text-slate-500">{r.source === "VENDOR" ? "Vendor" : "Market"}</span>
        </span>
      ),
    },
    {
      key: "items",
      header: "Material",
      render: (r) => (
        <span className="block min-w-44">
          {r.items?.length ? r.items.map((it, i) => (
            <span key={i} className="block text-slate-800">
              <span className="font-medium">{it.name}</span>
              {it.size && <span className="text-slate-600"> {it.size}</span>}
              <span className="text-slate-600"> · {formatQty(it.quantity)} {it.unit}</span>
              <span className="text-xs text-slate-500"> × {money(it.rate)}/{it.rateUnit ?? it.unit}</span>
            </span>
          )) : <span className="text-slate-500">—</span>}
          {r.note && <span className="block text-xs text-slate-500">{r.note}</span>}
        </span>
      ),
    },
    { key: "status", header: "Status", render: (r) => <Badge tone={VENDOR_STATUS_TONE[r.status]}>{VENDOR_STATUS_LABELS[r.status]}</Badge> },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      sortValue: (r) => r.amount,
      render: (r) => (
        <span className={cn("block font-semibold", r.status === "UNPAID" ? "text-amber-700" : "text-slate-900")}>
          {money(r.amount)}
          {r.status === "PARTLY" && <span className="block text-xs font-medium text-amber-700">Due {money(r.amount - r.paid)}</span>}
        </span>
      ),
    },
    { key: "actions", header: <span className="sr-only">Actions</span>, render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => (r.entry ? remove("ledger", r.id) : remove("expenses", r.id))} deleteTitle="Delete this material entry?" /> },
  ];
  return (
    <>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        initialSort={{ key: "date", dir: "desc" }}
        pageSize={25}
        searchText={(r) => `${r.from} ${r.note} ${r.items?.map((i) => `${i.name} ${i.size ?? ""}`).join(" ") ?? ""} ${lookup.project.get(r.projectId)?.name ?? ""}`}
        searchPlaceholder="Search item, vendor, shop…"
        emptyTitle="No material yet"
        emptyDescription="Use Add material to record what came to a site."
        toolbar={
          <>
            <FilterSelect label="From" value={from} onChange={setFrom}>
              <option value="">Vendors & market</option>
              <option value="VENDOR">Vendors only</option>
              <option value="MARKET">Market only</option>
            </FilterSelect>
            <FilterSelect label="Status" value={status} onChange={setStatus}>
              <option value="">Paid & unpaid</option>
              <option value="PAID">Paid only</option>
              <option value="UNPAID">Unpaid / partly paid</option>
            </FilterSelect>
            <DateRangeFilter value={range} onChange={setRange} />
          </>
        }
        footer={(rs) => (
          <tr>
            <td className="px-4 py-3" colSpan={columns.length - 2}>Total ({rs.length}) · still due {money(sum(rs, (r) => r.amount - r.paid))}</td>
            <td className="tabular px-4 py-3 text-right">{money(sum(rs, (r) => r.amount))}</td>
            <td />
          </tr>
        )}
      />
      {edit?.entry && <LedgerEntryForm type="VENDOR" entry={edit.entry} onClose={() => setEdit(undefined)} />}
      {edit?.expense && <ExpenseForm expense={edit.expense} onClose={() => setEdit(undefined)} />}
    </>
  );
}
