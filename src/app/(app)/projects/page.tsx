"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LayoutGrid, List, MapPin, Plus } from "lucide-react";
import { formatMoney, PROJECT_STATUS_LABELS } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge, ProjectStatusBadge, ProgressBar } from "@/components/ui/Badge";
import { FilterSelect } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { BalanceText, ProjectsTable, useProjectRows } from "@/components/domain/tables";
import { ProjectForm } from "@/components/forms/forms";
import { cn } from "@/lib/cn";

export default function ProjectsPage() {
  const router = useRouter();
  const all = useProjectRows();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [view, setView] = useState<"cards" | "table">("cards");
  const [form, setForm] = useState(false);
  const t = q.trim().toLowerCase();
  const rows = all.filter((p) => (!status || p.status === status) && (!t || `${p.name} ${p.code} ${p.clientName} ${p.location}`.toLowerCase().includes(t)));

  const filters = (
    <FilterSelect label="Status" value={status} onChange={setStatus}>
      <option value="">All statuses</option>
      {Object.entries(PROJECT_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </FilterSelect>
  );

  return (
    <>
      <PageHeader title="Projects" description="With Material and Labour rate projects" actions={<Button onClick={() => setForm(true)}><Plus className="size-4" /> New project</Button>} />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        {view === "cards" && (
          <>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search project, code, client…" aria-label="Search projects" className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-72" />
            {filters}
          </>
        )}
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1 sm:ml-auto">
          {([["cards", LayoutGrid, "Cards"], ["table", List, "Table"]] as const).map(([v, Icon, label]) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={cn("flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium", view === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-600")}>
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      {view === "table" ? (
        <Card><ProjectsTable rows={all.filter((p) => !status || p.status === status)} toolbar={filters} /></Card>
      ) : all.length === 0 ? (
        <Card><EmptyState title="No projects yet" description="Create your first project to start recording payments, ledgers and expenses." action={<Button onClick={() => setForm(true)}><Plus className="size-4" /> New project</Button>} /></Card>
      ) : rows.length === 0 ? (
        <Card><EmptyState title="No projects found" description="Try another search or status." /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-300 hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">{p.code}</p>
                  <h2 className="truncate font-semibold text-slate-900 group-hover:text-brand-700">{p.name}</h2>
                  <p className="truncate text-sm text-slate-500">{p.clientName}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <ProjectStatusBadge status={p.status} />
                  {p.type === "LABOUR_RATE" && <Badge tone="violet">Labour rate</Badge>}
                </div>
              </div>
              <p className="mt-2 flex items-center gap-1 truncate text-xs text-slate-500"><MapPin className="size-3.5 shrink-0" /> {p.location}</p>
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs text-slate-500">
                  <span>Received from client</span>
                  <span className="tabular">{formatMoney(p.f.received)} of {formatMoney(p.contractAmount)}</span>
                </div>
                <ProgressBar value={p.contractAmount ? (p.f.received / p.contractAmount) * 100 : 0} showLabel={false} />
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs">
                <div>
                  <dt className="text-slate-500">Expenses</dt>
                  <dd className="tabular font-semibold text-slate-900">{formatMoney(p.f.totalExpenses)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Cash in hand</dt>
                  <dd className={cn("tabular font-semibold", p.f.cash < 0 ? "text-red-700" : "text-slate-900")}>{formatMoney(p.f.cash)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Owed to contractors</dt>
                  <dd className="tabular"><BalanceText value={p.f.contractorPayable} /></dd>
                </div>
              </dl>
            </Link>
          ))}
        </div>
      )}
      {form && <ProjectForm onClose={() => setForm(false)} onSaved={(id) => router.push(`/projects/${id}`)} />}
    </>
  );
}
