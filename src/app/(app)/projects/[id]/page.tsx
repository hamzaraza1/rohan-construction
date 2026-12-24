"use client";

import { useParams, useRouter } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { ArrowDownLeft, HandCoins, HardHat, MapPin, Pencil, Phone, Receipt, Package, Trash2, Truck, User } from "lucide-react";
import { useStore } from "@/lib/store";
import { useTab } from "@/lib/use-tab";
import { financials } from "@/lib/calculations";
import { formatDate, formatMoney, formatQty, PROJECT_TYPE_LABELS } from "@/lib/format";
import type { PartyType } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardHeader, DetailList, StatCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge, ProjectStatusBadge, ProgressBar } from "@/components/ui/Badge";
import { Tabs } from "@/components/ui/Tabs";
import { EmptyState } from "@/components/ui/EmptyState";
import { ConfirmDialog } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { AccountsTable, BalanceText, CashBookTable, MaterialSummary, ClientPaymentsTable, ExpensesTable, WithdrawalsTable } from "@/components/domain/tables";
import { MARKET_PURCHASE } from "@/lib/mock-data";
import { AddMaterialForm, ClientPaymentForm, ExpenseForm, LedgerEntryForm, ProjectForm, WithdrawalForm } from "@/components/forms/forms";

const TABS = ["overview", "payments", "vendors", "contractors", "expenses", "withdrawals", "cashbook"] as const;
type Form = "edit" | "payment" | "expense" | "market" | "material" | "withdrawal" | PartyType | null;

function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const { data, remove } = useStore();
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useTab<(typeof TABS)[number]>("overview", TABS);
  const [form, setForm] = useState<Form>(null);
  const [confirm, setConfirm] = useState(false);
  const project = data.projects.find((p) => p.id === id);
  const f = useMemo(() => financials(data, id), [data, id]);

  if (!project) return <Card><EmptyState title="Project not found" description="It may have been deleted." /></Card>;

  const counts = {
    payments: data.clientPayments.filter((c) => c.projectId === id).length,
    vendors: new Set(data.ledger.filter((e) => e.projectId === id && e.partyType === "VENDOR").map((e) => e.partyId)).size,
    contractors: new Set(data.ledger.filter((e) => e.projectId === id && e.partyType === "CONTRACTOR").map((e) => e.partyId)).size,
    expenses: data.expenses.filter((e) => e.projectId === id).length,
    withdrawals: data.withdrawals.filter((w) => w.projectId === id).length,
  };
  const hasRecords = counts.payments + counts.vendors + counts.contractors + counts.expenses + counts.withdrawals > 0;

  const labour = project.type === "LABOUR_RATE";
  const add = (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" onClick={() => setForm("payment")}><ArrowDownLeft className="size-4" /> Client payment</Button>
      {!labour && <Button size="sm" variant="secondary" onClick={() => setForm("VENDOR")}><Truck className="size-4" /> Vendor entry</Button>}
      <Button size="sm" variant="secondary" onClick={() => setForm("CONTRACTOR")}><HardHat className="size-4" /> Contractor entry</Button>
      {!labour && <Button size="sm" variant="secondary" onClick={() => setForm("material")}><Package className="size-4" /> Add material</Button>}
      <Button size="sm" variant="secondary" onClick={() => setForm("expense")}><Receipt className="size-4" /> Site expense</Button>
      <Button size="sm" variant="secondary" onClick={() => setForm("withdrawal")}><HandCoins className="size-4" /> Withdrawal</Button>
    </div>
  );

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Projects", href: "/projects" }, { label: project.code }]}
        title={project.name}
        meta={
          <>
            <ProjectStatusBadge status={project.status} />
            {labour && <Badge tone="violet">Labour rate</Badge>}
            <span className="flex items-center gap-1"><User className="size-4 text-slate-400" /> {project.clientName}</span>
            <span className="flex items-center gap-1"><Phone className="size-4 text-slate-400" /> {project.clientPhone}</span>
            <span className="flex items-center gap-1"><MapPin className="size-4 text-slate-400" /> {project.location}</span>
          </>
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setForm("edit")}><Pencil className="size-4" /> Edit</Button>
            <Button variant="secondary" onClick={() => (hasRecords ? toast("This project has entries. Change its status instead of deleting it.", "info") : setConfirm(true))} aria-label="Delete project"><Trash2 className="size-4" /></Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Received from client" value={formatMoney(f.received)} hint={`${formatMoney(f.clientDue)} still to receive`} tone="positive" />
        <StatCard label="Total expenses" value={formatMoney(f.totalExpenses)} hint={`Vendors + contractors + site + ${formatMoney(f.withdrawals)} withdrawals`} />
        <StatCard label="Cash in hand" value={formatMoney(f.cash)} hint="Received − total expenses" tone={f.cash < 0 ? "negative" : "brand"} />
        <StatCard label="Owed to contractors" value={formatMoney(f.contractorPayable)} hint={`Vendors unpaid ${formatMoney(f.vendorUnpaid)}`} tone="warning" />
      </div>

      <div className="no-print mt-6">{add}</div>

      <Tabs
        className="mt-6 mb-4"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "overview", label: "Overview" },
          { value: "payments", label: "Client payments", count: counts.payments },
          { value: "vendors", label: "Vendors", count: counts.vendors },
          { value: "contractors", label: "Contractors", count: counts.contractors },
          { value: "expenses", label: "Site expenses", count: counts.expenses },
          { value: "withdrawals", label: "Withdrawals", count: counts.withdrawals },
          { value: "cashbook", label: "Cash book" },
        ]}
      />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Project hisaab" description="How the cash in hand is worked out" />
            <dl className="divide-y divide-slate-100 text-sm">
              {[
                ["Received from client", f.received, "text-emerald-700", "+"],
                ["Paid to vendors", f.vendorPaid, "", "−"],
                ["Paid to contractors", f.contractorPaid, "", "−"],
                ["Site expenses", f.siteExpenses, "", "−"],
                ["Partner withdrawals", f.withdrawals, "", "−"],
              ].map(([label, value, cls, sign]) => (
                <div key={label as string} className="flex justify-between px-5 py-2.5">
                  <dt className="text-slate-600"><span className="inline-block w-4 text-slate-400">{sign}</span>{label}</dt>
                  <dd className={`tabular font-medium ${cls || "text-slate-900"}`}>{formatMoney(value as number)}</dd>
                </div>
              ))}
              <div className="flex justify-between bg-slate-50 px-5 py-3 font-semibold">
                <dt className="text-slate-900"><span className="inline-block w-4">=</span>Cash in hand</dt>
                <dd className={`tabular ${f.cash < 0 ? "text-red-700" : "text-slate-900"}`}>{formatMoney(f.cash)}</dd>
              </div>
            </dl>
          </Card>
          <div className="min-w-0 space-y-6">
            <Card>
              <CardHeader title="Contract" />
              <div className="px-5 pt-4">
                <div className="mb-1 flex justify-between text-xs text-slate-500">
                  <span>Received</span>
                  <span className="tabular">{formatMoney(f.received)} of {formatMoney(project.contractAmount)}</span>
                </div>
                <ProgressBar value={Math.round(project.contractAmount ? (f.received / project.contractAmount) * 100 : 0)} />
              </div>
              <DetailList
                items={[
                  ["Contract type", PROJECT_TYPE_LABELS[project.type ?? "WITH_MATERIAL"]],
                  ...(labour ? ([["Labour rate", `${formatMoney(project.labourRate ?? 0)} per Sq ft${project.coveredArea ? ` × ${formatQty(project.coveredArea)} Sq ft` : ""}`]] as [string, string][]) : []),
                  ["Contract amount", formatMoney(project.contractAmount)],
                  ["Still to receive", formatMoney(f.clientDue)],
                  ["Start date", formatDate(project.startDate)],
                  ["Completion date", formatDate(project.endDate)],
                  ["Notes", project.notes],
                ]}
              />
            </Card>
            <Card>
              <CardHeader title="Ledgers on this site" />
              <DetailList
                items={[
                  ["Paid to vendors", formatMoney(f.vendorPaid)],
                  ["Advance with vendors", <span key="va" className={f.vendorAdvanceLeft > 0 ? "font-semibold text-violet-700" : ""}>{formatMoney(Math.max(0, f.vendorAdvanceLeft))}</span>],
                  ["Unpaid to vendors", <span key="vu" className={f.vendorUnpaid ? "font-semibold text-amber-700" : ""}>{formatMoney(f.vendorUnpaid)}</span>],
                  ["Contractor bills", formatMoney(f.contractorBilled)],
                  ["Contractor balance", <BalanceText key="c" value={f.contractorPayable - f.contractorAdvance} />],
                ]}
              />
            </Card>
          </div>
        </div>
      )}
      {tab === "payments" && <Card><ClientPaymentsTable projectId={id} /></Card>}
      {tab === "vendors" && (
        <Card>
          <CardHeader title="Vendors on this site" description="Paid and unpaid per vendor. Click a row to see the entries." />
          <AccountsTable type="VENDOR" projectId={id} />
        </Card>
      )}
      {tab === "vendors" && (
        <Card className="mt-6">
          <CardHeader title="Material received at this site" description="Total of every item, from vendors and the market" />
          <MaterialSummary projectId={id} withMarket />
        </Card>
      )}
      {tab === "contractors" && (
        <Card>
          <CardHeader title="Contractor ledgers for this site" description="Click a row to open that contractor's ledger for this site" />
          <AccountsTable type="CONTRACTOR" projectId={id} />
        </Card>
      )}
      {tab === "expenses" && <Card><ExpensesTable projectId={id} /></Card>}
      {tab === "withdrawals" && <Card><WithdrawalsTable projectId={id} /></Card>}
      {tab === "cashbook" && <Card><CashBookTable projectId={id} /></Card>}

      {form === "edit" && <ProjectForm project={project} onClose={() => setForm(null)} />}
      {form === "payment" && <ClientPaymentForm projectId={id} onClose={() => setForm(null)} />}
      {form === "material" && <AddMaterialForm projectId={id} onClose={() => setForm(null)} />}
      {(form === "expense" || form === "market") && <ExpenseForm projectId={id} category={form === "market" ? MARKET_PURCHASE : undefined} onClose={() => setForm(null)} />}
      {form === "withdrawal" && <WithdrawalForm projectId={id} onClose={() => setForm(null)} />}
      {(form === "VENDOR" || form === "CONTRACTOR") && <LedgerEntryForm type={form} projectId={id} onClose={() => setForm(null)} />}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          remove("projects", id);
          toast("Project deleted");
          router.push("/projects");
        }}
        title={`Delete ${project.name}?`}
        message="This project has no entries. It will be removed permanently."
      />
    </>
  );
}

export default function Page() {
  return (
    <Suspense>
      <ProjectPage />
    </Suspense>
  );
}
