"use client";

import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Banknote, FileSignature, HandCoins, FileText, MapPin, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { useLookup, useStore } from "@/lib/store";
import { accounts, contractOf, paidOf, partyTotals, sum } from "@/lib/calculations";
import { contractRateLabel, formatDate, formatMoney, PARTY_LABELS } from "@/lib/format";
import { todayIso } from "@/lib/dates";
import type { EntryKind, Party, PartyType } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardHeader, StatCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Tabs } from "@/components/ui/Tabs";
import { EmptyState } from "@/components/ui/EmptyState";
import { DataTable, FilterSelect, type Column } from "@/components/ui/DataTable";
import { ConfirmDialog } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { AccountsTable, BalanceText, LedgerTable, MaterialSummary } from "./tables";
import { RowActions } from "./RowActions";
import { ContractForm, LedgerEntryForm, PartyForm } from "@/components/forms/forms";
import { cn } from "@/lib/cn";

const keyOf = (t: PartyType) => (t === "VENDOR" ? "vendors" : "contractors");

/** List page shared by Vendors and Contractors. */
export function PartyListPage({ type }: { type: PartyType }) {
  const { data, remove } = useStore();
  const router = useRouter();
  const L = PARTY_LABELS[type];
  const parties = data[keyOf(type)];
  const [form, setForm] = useState<{ party?: Party } | null>(null);
  const [entry, setEntry] = useState<EntryKind | "ADVANCE" | null>(null);
  const [status, setStatus] = useState("active");
  const [view, setView] = useState<"list" | "ledgers">("list");
  const [contract, setContract] = useState(false);

  const rows = useMemo(
    () => parties.map((p) => ({ ...p, t: partyTotals(data, type, p.id) })).filter((p) => status === "all" || (status === "active") === p.isActive),
    [data, parties, type, status],
  );
  const all = useMemo(() => accounts(data, { partyType: type }), [data, type]);
  const isVendor = type === "VENDOR";
  const month = todayIso().slice(0, 7);
  const paidThisMonth = sum(data.ledger.filter((e) => e.partyType === type && e.date.startsWith(month)), paidOf);
  type R = (typeof rows)[number];

  const columns: Column<R>[] = [
    {
      key: "name",
      header: L.one,
      sortValue: (r) => r.name,
      render: (r) => (
        <div className="min-w-44">
          <span className="font-medium text-brand-700">{r.name}</span>
          <span className="block text-xs text-slate-500">{r.phone}</span>
        </div>
      ),
    },
    { key: "work", header: L.workLabel, render: (r) => <span className="flex flex-wrap gap-1">{r.work}{!r.isActive && <Badge tone="red">Inactive</Badge>}</span> },
    { key: "sites", header: "Sites", align: "center", sortValue: (r) => r.t.sites, render: (r) => r.t.sites },
    ...(isVendor
      ? [
          { key: "paid", header: "Paid", align: "right" as const, sortValue: (r: R) => r.t.paid, render: (r: R) => <span className="font-semibold">{formatMoney(r.t.paid)}</span> },
          { key: "unpaid", header: "Unpaid", align: "right" as const, sortValue: (r: R) => r.t.unpaid, render: (r: R) => (r.t.unpaid ? <span className="font-semibold text-amber-700">{formatMoney(r.t.unpaid)}</span> : <span className="text-slate-400">{formatMoney(0)}</span>) },
          { key: "advance", header: "Advance left", align: "right" as const, sortValue: (r: R) => r.t.advanceLeft, render: (r: R) => (r.t.advanceLeft > 0 ? <span className="font-semibold text-violet-700">{formatMoney(r.t.advanceLeft)}</span> : <span className="text-slate-400">{formatMoney(0)}</span>) },
          { key: "last", header: "Last entry", sortValue: (r: R) => r.t.lastDate ?? "", render: (r: R) => <span className="whitespace-nowrap text-slate-500">{formatDate(r.t.lastDate)}</span> },
        ]
      : [
    { key: "billed", header: "Total bills", align: "right" as const, sortValue: (r: R) => r.t.billed, render: (r: R) => formatMoney(r.t.billed) },
    { key: "paid", header: "Total paid", align: "right" as const, sortValue: (r: R) => r.t.paid, render: (r: R) => formatMoney(r.t.paid) },
    {
      key: "payable",
      header: "Payable",
      align: "right" as const,
      sortValue: (r: R) => r.t.payable,
      render: (r: R) => (
        <span>
          <BalanceText value={r.t.payable} />
          {r.t.advance > 0 && <span className="block text-xs text-blue-700">{formatMoney(r.t.advance)} advance</span>}
        </span>
      ),
    },
        ]),
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      render: (r) => (
        <RowActions
          onEdit={() => setForm({ party: r })}
          onDelete={() => remove(keyOf(type), r.id)}
          disabledReason={r.t.entries > 0 ? `${r.name} has ledger entries. Mark as inactive instead of deleting.` : undefined}
          deleteTitle={`Delete ${r.name}?`}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={L.many}
        description={`Each ${L.one.toLowerCase()} has a separate ledger for every site`}
        actions={
          <>
            {!isVendor && <Button variant="secondary" onClick={() => setContract(true)}><FileSignature className="size-4" /> Add contract</Button>}
            {!isVendor && <Button variant="secondary" onClick={() => setEntry("BILL")}><FileText className="size-4" /> Add bill</Button>}
            {isVendor && <Button variant="secondary" onClick={() => setEntry("ADVANCE")}><HandCoins className="size-4" /> Advance payment</Button>}
            <Button variant="secondary" onClick={() => setEntry("PAYMENT")}><Banknote className="size-4" /> {isVendor ? "Add entry" : "Add payment"}</Button>
            <Button onClick={() => setForm({})}><Plus className="size-4" /> Add {L.one.toLowerCase()}</Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label={`Active ${L.many.toLowerCase()}`} value={parties.filter((p) => p.isActive).length} hint={`${all.length} site ledgers`} tone="brand" />
        {isVendor ? (
          <>
            <StatCard label="Total paid" value={formatMoney(sum(all, (a) => a.paid))} hint="All vendors, all sites" />
            <StatCard label="Unpaid" value={formatMoney(sum(all, (a) => a.unpaid))} hint="Material not paid yet" tone={sum(all, (a) => a.unpaid) > 0 ? "warning" : undefined} />
            <StatCard label="Advance with vendors" value={formatMoney(sum(all, (a) => Math.max(0, a.advanceLeft)))} hint={`Paid this month ${formatMoney(paidThisMonth)}`} />
          </>
        ) : (
          <>
            <StatCard label="Contracts + bills" value={formatMoney(sum(all, (a) => a.billed))} />
            <StatCard label="Total paid" value={formatMoney(sum(all, (a) => a.paid))} />
            <StatCard label="Payable" value={formatMoney(sum(all.filter((a) => a.balance > 0), (a) => a.balance))} hint={`${formatMoney(-sum(all.filter((a) => a.balance < 0), (a) => a.balance))} advance with them`} tone="warning" />
          </>
        )}
      </div>

      <Tabs className="mt-6 mb-4" value={view} onChange={setView} tabs={[{ value: "list", label: L.many, count: parties.length }, { value: "ledgers", label: isVendor ? "Payments by site" : "All site ledgers", count: all.length }]} />

      {view === "list" ? (
        <Card>
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(r) => r.id}
            onRowClick={(r) => router.push(`${L.path}/${r.id}`)}
            searchText={(r) => `${r.name} ${r.phone} ${r.work}`}
            searchPlaceholder="Search name, phone, work…"
            initialSort={{ key: isVendor ? "unpaid" : "payable", dir: "desc" }}
            toolbar={
              <FilterSelect label="Status" value={status} onChange={setStatus}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="all">All</option>
              </FilterSelect>
            }
          />
        </Card>
      ) : (
        <Card>
          <CardHeader title={isVendor ? "Payments by site" : "All site ledgers"} description={`One row per ${L.one.toLowerCase()} per site. Click to open.`} />
          <AccountsTable type={type} />
        </Card>
      )}
      {form && <PartyForm type={type} party={form.party} onClose={() => setForm(null)} onSaved={(id) => router.push(`${L.path}/${id}`)} />}
      {entry && <LedgerEntryForm type={type} kind={entry === "ADVANCE" ? "PAYMENT" : entry} advance={entry === "ADVANCE"} onClose={() => setEntry(null)} />}
      {contract && <ContractForm onClose={() => setContract(false)} />}
    </>
  );
}

/** Detail page: one vendor / contractor, a ledger per site. ?site= picks the site. */
export function PartyDetailPage({ type }: { type: PartyType }) {
  const { id } = useParams<{ id: string }>();
  const { data, remove } = useStore();
  const lookup = useLookup();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();
  const L = PARTY_LABELS[type];
  const isVendor = type === "VENDOR";
  const party = data[keyOf(type)].find((p) => p.id === id);
  const [form, setForm] = useState(false);
  const [entry, setEntry] = useState<EntryKind | "ADVANCE" | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [contract, setContract] = useState(false);

  const sites = useMemo(() => accounts(data, { partyType: type, partyId: id }).sort((a, b) => (lookup.project.get(a.projectId)?.name ?? "").localeCompare(lookup.project.get(b.projectId)?.name ?? "")), [data, type, id, lookup]);
  const t = useMemo(() => partyTotals(data, type, id), [data, type, id]);
  const site = params.get("site") ?? "";
  const setSite = (s: string) => router.replace(s ? `${pathname}?site=${s}` : pathname, { scroll: false });
  const selected = sites.find((s) => s.projectId === site);

  const siteContract = !isVendor && site ? contractOf(data.ledger, id, site) : undefined;
  const contracts = isVendor ? [] : data.ledger.filter((e) => e.contract && e.partyType === "CONTRACTOR" && e.partyId === id);

  if (!party) return <Card><EmptyState title={`${L.one} not found`} description="It may have been deleted." /></Card>;
  const project = site ? lookup.project.get(site) : undefined;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: L.many, href: L.path }, { label: party.name }]}
        title={party.name}
        meta={
          <>
            <Badge>{party.work}</Badge>
            {!party.isActive && <Badge tone="red">Inactive</Badge>}
            {party.phone && <span className="flex items-center gap-1"><Phone className="size-4 text-slate-400" /> {party.phone}</span>}
            {party.address && <span className="flex items-center gap-1"><MapPin className="size-4 text-slate-400" /> {party.address}</span>}
          </>
        }
        actions={
          <>
            {!isVendor && <Button variant="secondary" onClick={() => setContract(true)}><FileSignature className="size-4" /> {siteContract ? "Edit contract" : "Contract"}</Button>}
            {!isVendor && <Button variant="secondary" onClick={() => setEntry("BILL")}><FileText className="size-4" /> Add bill</Button>}
            {isVendor && <Button variant="secondary" onClick={() => setEntry("ADVANCE")}><HandCoins className="size-4" /> Advance payment</Button>}
            <Button onClick={() => setEntry("PAYMENT")}><Banknote className="size-4" /> {isVendor ? "Add entry" : "Add payment"}</Button>
            <Button variant="secondary" onClick={() => setForm(true)} aria-label={`Edit ${L.one.toLowerCase()}`}><Pencil className="size-4" /></Button>
            <Button variant="secondary" onClick={() => (t.entries > 0 ? toast("This name has ledger entries. Mark it inactive instead.", "info") : setConfirm(true))} aria-label={`Delete ${L.one.toLowerCase()}`}><Trash2 className="size-4" /></Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Sites" value={t.sites} hint="Separate ledger for each" tone="brand" />
        {isVendor ? (
          <>
            <StatCard label="Total paid" value={formatMoney(t.paid)} hint="All sites" />
            <StatCard label="Unpaid" value={formatMoney(t.unpaid)} hint="Material not paid yet" tone={t.unpaid > 0 ? "warning" : undefined} />
            <StatCard label="Advance with vendor" value={formatMoney(sum(sites, (a) => Math.max(0, a.advanceLeft)))} hint={`Last entry ${formatDate(t.lastDate)}`} />
          </>
        ) : (
          <>
            <StatCard label="Contract + bills" value={formatMoney(t.billed)} hint={contracts.length ? `Contracts ${formatMoney(sum(contracts, (c) => c.amount))}` : "No contract yet"} />
            <StatCard label="Total paid" value={formatMoney(t.paid)} hint="All sites" />
            <StatCard label="Payable" value={formatMoney(t.payable)} hint={t.advance > 0 ? `${formatMoney(t.advance)} advance on some sites` : "All sites"} tone="warning" />
          </>
        )}
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-slate-500 uppercase">{isVendor ? "Choose a site" : "Choose a site ledger"}</h2>
      <div className="no-print flex gap-3 overflow-x-auto pb-2">
        <SiteChip active={!site} onClick={() => setSite("")} title="All sites" sub={`${t.entries} entries`} value={isVendor ? t.paid : t.balance} unpaid={isVendor ? t.unpaid : undefined} advance={isVendor ? sum(sites, (a) => Math.max(0, a.advanceLeft)) : undefined} />
        {sites.map((s) => (
          <SiteChip key={s.projectId} active={site === s.projectId} onClick={() => setSite(s.projectId)} title={lookup.project.get(s.projectId)?.name ?? ""} sub={[lookup.project.get(s.projectId)?.code, !isVendor && contractOf(data.ledger, id, s.projectId) ? `Contract ${formatMoney(contractOf(data.ledger, id, s.projectId)!.amount)}` : ""].filter(Boolean).join(" · ")} value={isVendor ? s.paid : s.balance} unpaid={isVendor ? s.unpaid : undefined} advance={isVendor ? Math.max(0, s.advanceLeft) : undefined} />
        ))}
      </div>

      {!isVendor && selected && siteContract && (
        <Card className="mt-3">
          <CardHeader
            title={`Contract: ${project?.name ?? ""}`}
            description={siteContract.description !== "Contract" ? siteContract.description : `Agreed on ${formatDate(siteContract.date)}`}
            actions={<Button size="sm" variant="secondary" onClick={() => setContract(true)}><Pencil className="size-4" /> Edit</Button>}
          />
          <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Contract amount</p>
              <p className="tabular text-lg font-semibold text-slate-900">{formatMoney(siteContract.amount)}</p>
              {siteContract.rate ? <p className="tabular text-xs text-slate-500">Rate: {contractRateLabel(siteContract)}</p> : null}
            </div>
            <div><p className="text-xs text-slate-500">Extra bills</p><p className="tabular text-lg font-semibold text-slate-900">{formatMoney(selected.billed - siteContract.amount)}</p></div>
            <div><p className="text-xs text-slate-500">Paid</p><p className="tabular text-lg font-semibold text-emerald-700">{formatMoney(selected.paid)}</p></div>
            <div><p className="text-xs text-slate-500">{selected.balance >= 0 ? "Remaining to pay" : "Paid extra"}</p><p className={cn("tabular text-lg font-semibold", selected.balance >= 0 ? "text-amber-700" : "text-blue-700")}>{formatMoney(Math.abs(selected.balance))}</p></div>
          </div>
          {siteContract.notIncluded && (
            <div className="border-t border-slate-100 px-5 py-4 text-sm">
              <p className="font-medium text-slate-700">Not included in this contract</p>
              <p className="mt-1 whitespace-pre-line text-slate-600">{siteContract.notIncluded}</p>
            </div>
          )}
        </Card>
      )}

      <Card className="mt-3">
        <CardHeader
          title={isVendor ? (project ? `Entries: ${project.name}` : "All entries, every site") : project ? `Ledger: ${project.name}` : "All entries, every site"}
          description={
            isVendor ? (
              `Paid ${formatMoney(selected ? selected.paid : t.paid)} · Unpaid ${formatMoney(selected ? selected.unpaid : t.unpaid)}` +
              ((selected ? selected.advanceLeft : sum(sites, (a) => a.advanceLeft)) > 0 ? ` · Advance left ${formatMoney(selected ? selected.advanceLeft : sum(sites, (a) => Math.max(0, a.advanceLeft)))}` : "")
            ) : selected ? (
              <>{siteContract ? "Contract + bills" : "Bills"} {formatMoney(selected.billed)} · Paid {formatMoney(selected.paid)} · Balance <BalanceText value={selected.balance} /></>
            ) : (
              "Pick a site above to see its own ledger with a running balance"
            )
          }
        />
        <LedgerTable key={site} type={type} partyId={id} projectId={site || undefined} />
      </Card>

      {type === "VENDOR" && (
        <Card className="mt-6">
          <CardHeader title={project ? `Material received at ${project.name}` : "Material received, all sites"} description="Total quantity of each item paid for to this vendor" />
          <MaterialSummary key={site} partyId={id} projectId={site || undefined} />
        </Card>
      )}

      {form && <PartyForm type={type} party={party} onClose={() => setForm(false)} />}
      {contract && <ContractForm partyId={id} projectId={site || undefined} onClose={() => setContract(false)} />}
      {entry && <LedgerEntryForm type={type} partyId={id} projectId={site || undefined} kind={entry === "ADVANCE" ? "PAYMENT" : entry} advance={entry === "ADVANCE"} onClose={() => setEntry(null)} />}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          remove(keyOf(type), id);
          toast(`${L.one} deleted`);
          router.push(L.path);
        }}
        title={`Delete ${party.name}?`}
        message="This name has no ledger entries and will be removed."
      />
    </>
  );
}

function SiteChip({ active, onClick, title, sub, value, unpaid, advance }: { active: boolean; onClick: () => void; title: string; sub: string; value: number; unpaid?: number; advance?: number }) {
  const paidOnly = unpaid !== undefined;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn("min-w-44 shrink-0 rounded-xl border bg-white px-4 py-3 text-left transition", active ? "border-brand-600 shadow-sm ring-2 ring-brand-500/20" : "border-slate-200 hover:border-slate-300")}
    >
      <span className="block truncate text-sm font-medium text-slate-900">{title}</span>
      <span className="block text-xs text-slate-500">{sub}</span>
      <span className="tabular mt-1 block text-sm">{paidOnly ? <span className="font-semibold text-slate-900">{formatMoney(value)} <span className="font-normal text-slate-500">paid</span>{unpaid ? <span className="block text-xs font-medium text-amber-700">{formatMoney(unpaid)} unpaid</span> : null}{advance ? <span className="block text-xs font-medium text-violet-700">{formatMoney(advance)} advance left</span> : null}</span> : <BalanceText value={value} />}</span>
    </button>
  );
}
