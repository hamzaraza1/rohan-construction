"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowRight, Building2, CheckCircle2, HardHat, Plus, Receipt, Truck, Wallet, Zap } from "lucide-react";
import { useLookup, useStore } from "@/lib/store";
import { todayIso } from "@/lib/dates";
import { accounts, financials, monthlyCashFlow, sum } from "@/lib/calculations";
import { formatMoney, formatMoneyShort } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardHeader, StatCard } from "@/components/ui/Card";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CashFlowChart } from "@/components/charts/Charts";
import { CashBookTable, ProjectsTable, useProjectRows } from "@/components/domain/tables";
import { ClientPaymentForm, ExpenseForm, ProjectForm } from "@/components/forms/forms";
import { GettingStarted } from "@/components/domain/GettingStarted";

export default function DashboardPage() {
  const { data, session } = useStore();
  const lookup = useLookup();
  const [form, setForm] = useState<"payment" | "expense" | "project" | null>(null);
  const f = useMemo(() => financials(data), [data]);
  const monthly = useMemo(() => monthlyCashFlow(data, todayIso().slice(0, 7), 12), [data]);
  const rows = useProjectRows();
  const count = (s: string) => data.projects.filter((p) => p.status === s).length;

  const topPayables = useMemo(
    () =>
      accounts(data, { partyType: "CONTRACTOR" })
        .filter((a) => a.balance > 0)
        .sort((a, b) => b.balance - a.balance)
        .slice(0, 6),
    [data],
  );

  const spendMix = [
    { label: "Vendor payments", value: f.vendorPaid, color: "bg-series-1" },
    { label: "Contractor payments", value: f.contractorPaid, color: "bg-series-2" },
    { label: "Site expenses", value: f.siteExpenses, color: "bg-series-3" },
  ];
  const spendTotal = sum(spendMix, (x) => x.value);

  return (
    <>
      <PageHeader
        title="Company overview"
        description={`Assalam-o-Alaikum, ${session.name.split(" ")[0]}. Here is where all sites stand today.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setForm("payment")}><ArrowDownLeft className="size-4" /> Client payment</Button>
            <Button variant="secondary" onClick={() => setForm("expense")}><Receipt className="size-4" /> Site expense</Button>
            <Button onClick={() => setForm("project")}><Plus className="size-4" /> New project</Button>
          </>
        }
      />

      <GettingStarted onNewProject={() => setForm("project")} />

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <StatCard label="Total projects" value={data.projects.length} icon={<Building2 className="size-5" />} tone="brand" hint={`${count("PLANNING")} planning · ${count("ON_HOLD")} on hold`} />
        <StatCard label="Active" value={count("ACTIVE")} icon={<Zap className="size-5" />} tone="positive" hint="Work in progress" />
        <StatCard label="Completed" value={count("COMPLETED")} icon={<CheckCircle2 className="size-5" />} hint="Handed over" />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-5">
        <StatCard label="Client payments" value={formatMoneyShort(f.received)} hint={`${formatMoneyShort(f.clientDue)} still to receive`} icon={<ArrowDownLeft className="size-5" />} tone="positive" />
        <StatCard label="Total expenses" value={formatMoneyShort(f.totalExpenses)} hint={`Incl. ${formatMoneyShort(f.withdrawals)} partner withdrawals`} icon={<Receipt className="size-5" />} />
        <StatCard label="Cash in hand" value={formatMoneyShort(f.cash)} hint="Received − total expenses" icon={<Wallet className="size-5" />} tone={f.cash < 0 ? "negative" : "brand"} />
        <StatCard label="Paid to vendors" value={formatMoneyShort(f.vendorPaid)} hint={[f.vendorUnpaid ? `${formatMoneyShort(f.vendorUnpaid)} unpaid` : "Nothing unpaid", f.vendorAdvanceLeft > 0 ? `${formatMoneyShort(f.vendorAdvanceLeft)} advance` : ""].filter(Boolean).join(" · ")} icon={<Truck className="size-5" />} />
        <StatCard label="Owed to contractors" value={formatMoneyShort(f.contractorPayable)} hint={f.contractorAdvance ? `${formatMoneyShort(f.contractorAdvance)} advance with contractors` : "No advances"} icon={<HardHat className="size-5" />} tone="warning" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Monthly cash flow" description="Last 12 months, all sites. Partner withdrawals not included." />
          <div className="px-2 pt-4 pb-2 sm:px-4">
            <CashFlowChart data={monthly} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Where the money went" description="All payments made, by type" />
          <div className="space-y-4 p-5">
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
              {spendMix.map((s) => (
                <div key={s.label} className={`${s.color} border-r-2 border-white last:border-r-0`} style={{ width: `${spendTotal ? (s.value / spendTotal) * 100 : 0}%` }} title={`${s.label}: ${formatMoney(s.value)}`} />
              ))}
            </div>
            <ul className="space-y-3">
              {spendMix.map((s) => (
                <li key={s.label} className="flex items-center gap-3 text-sm">
                  <span className={`size-2.5 rounded-sm ${s.color}`} />
                  <span className="flex-1 text-slate-600">{s.label}</span>
                  <span className="tabular font-medium text-slate-900">{formatMoney(s.value)}</span>
                  <span className="tabular w-10 text-right text-xs text-slate-500">{spendTotal ? Math.round((s.value / spendTotal) * 100) : 0}%</span>
                </li>
              ))}
              <li className="flex items-center gap-3 border-t border-slate-100 pt-3 text-sm">
                <span className="size-2.5" />
                <span className="flex-1 text-slate-600">Partner withdrawals <span className="text-xs text-slate-400">(also in total expenses)</span></span>
                <span className="tabular font-medium text-slate-900">{formatMoney(f.withdrawals)}</span>
                <span className="w-10" />
              </li>
            </ul>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Recent transactions" description="Latest money in and out, all projects" actions={<ButtonLink href="/reports?tab=cashbook" variant="ghost" size="sm">Cash book <ArrowRight className="size-4" /></ButtonLink>} />
          <CashBookTable limit={8} />
        </Card>
        <Card>
          <CardHeader title="Biggest payables" description="Contractor site ledgers with the most unpaid" />
          {topPayables.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">Nothing owed.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {topPayables.map((a) => {
                const party = (a.partyType === "VENDOR" ? lookup.vendor : lookup.contractor).get(a.partyId);
                return (
                  <li key={`${a.partyType}-${a.partyId}-${a.projectId}`}>
                    <Link href={`${a.partyType === "VENDOR" ? "/vendors" : "/contractors"}/${a.partyId}?site=${a.projectId}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                        {a.partyType === "VENDOR" ? <Truck className="size-4" /> : <HardHat className="size-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{party?.name}</span>
                        <span className="block truncate text-xs text-slate-500">{lookup.project.get(a.projectId)?.name}</span>
                      </span>
                      <span className="tabular text-sm font-semibold text-amber-700">{formatMoney(a.balance)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Project summary" description="Cash position and payables per site" actions={<ButtonLink href="/projects" variant="ghost" size="sm">All projects <ArrowRight className="size-4" /></ButtonLink>} />
        <ProjectsTable rows={rows} search={false} />
      </Card>

      {form === "payment" && <ClientPaymentForm onClose={() => setForm(null)} />}
      {form === "expense" && <ExpenseForm onClose={() => setForm(null)} />}
      {form === "project" && <ProjectForm onClose={() => setForm(null)} />}
    </>
  );
}
