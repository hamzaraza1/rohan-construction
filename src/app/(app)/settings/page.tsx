"use client";

import { useState } from "react";
import { Database, Eraser, Plus, X } from "lucide-react";
import { useExpenseCategories, useStore, useUnits } from "@/lib/store";
import { UNITS } from "@/lib/format";
import { MARKET_PURCHASE } from "@/lib/mock-data";
import { checkEmail, required, useForm, type Errors } from "@/lib/form";
import { sum } from "@/lib/calculations";
import { formatMoney } from "@/lib/format";
import type { AppSettings, Partner } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { FormField, Input } from "@/components/ui/Field";
import { ConfirmDialog } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { PartnerForm } from "@/components/forms/forms";
import { RowActions } from "@/components/domain/RowActions";

type F = Record<Exclude<keyof AppSettings, "expenseCategories" | "units">, string>;

export default function SettingsPage() {
  const { data, updateSettings, remove, reset } = useStore();
  const toast = useToast();
  const [partnerForm, setPartnerForm] = useState<{ partner?: Partner } | null>(null);
  const [confirm, setConfirm] = useState<"empty" | "sample" | null>(null);
  const { bind, errors, handleSubmit } = useForm<F>({ companyName: data.settings.companyName, phone: data.settings.phone, address: data.settings.address, adminName: data.settings.adminName, adminEmail: data.settings.adminEmail }, (v) => {
    const e: Errors<F> = {};
    const req = { companyName: "Company name", adminName: "Admin name" } as const;
    for (const [k, label] of Object.entries(req)) {
      const m = required(v[k as keyof F], label);
      if (m) e[k as keyof F] = m;
    }
    const em = checkEmail(v.adminEmail, true);
    if (em) e.adminEmail = em;
    return e;
  });
  const save = handleSubmit((v) => {
    updateSettings({ companyName: v.companyName.trim(), phone: v.phone.trim(), address: v.address.trim(), adminName: v.adminName.trim(), adminEmail: v.adminEmail.trim().toLowerCase() });
    toast("Settings saved");
  });
  const shares = sum(data.partners, (p) => p.sharePercent);

  return (
    <>
      <PageHeader title="Settings" description="Company details, partners and data" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Company & login" />
          <form onSubmit={save} noValidate className="space-y-4 p-5">
            <FormField label="Company name" htmlFor="companyName" error={errors.companyName} required>
              <Input {...bind("companyName")} />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Phone" htmlFor="phone">
                <Input {...bind("phone")} />
              </FormField>
              <FormField label="Address" htmlFor="address">
                <Input {...bind("address")} />
              </FormField>
              <FormField label="Admin name" htmlFor="adminName" error={errors.adminName} required>
                <Input {...bind("adminName")} />
              </FormField>
              <FormField label="Admin login email" htmlFor="adminEmail" error={errors.adminEmail} required>
                <Input {...bind("adminEmail")} type="email" />
              </FormField>
            </div>
            <div className="flex justify-end">
              <Button type="submit">Save settings</Button>
            </div>
          </form>
        </Card>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader
              title="Partners"
              description={shares === 100 ? "Shares add up to 100%" : `Shares add up to ${shares}% (should be 100%)`}
              actions={<Button size="sm" onClick={() => setPartnerForm({})}><Plus className="size-4" /> Add partner</Button>}
            />
            <DataTable
              rows={data.partners}
              rowKey={(r) => r.id}
              hidePagination
              columns={[
                { key: "name", header: "Partner", render: (r) => <span className="font-medium text-slate-900">{r.name}<span className="block text-xs font-normal text-slate-500">{r.phone}</span></span> },
                { key: "share", header: "Share", align: "right", render: (r) => `${r.sharePercent}%` },
                { key: "taken", header: "Withdrawn", align: "right", render: (r) => formatMoney(sum(data.withdrawals.filter((w) => w.partnerId === r.id), (w) => w.amount)) },
                {
                  key: "actions",
                  header: <span className="sr-only">Actions</span>,
                  render: (r) => {
                    const used = data.withdrawals.some((w) => w.partnerId === r.id);
                    return <RowActions onEdit={() => setPartnerForm({ partner: r })} onDelete={() => remove("partners", r.id)} disabledReason={used ? `${r.name} has withdrawals and cannot be deleted.` : undefined} deleteTitle={`Delete ${r.name}?`} />;
                  },
                },
              ]}
            />
          </Card>

          <ExpenseCategoriesCard />
          <UnitsCard />

          <Card>
            <CardHeader title="Data" description="Everything is saved in this browser only, until the real database is built in Stage 2." />
            <div className="divide-y divide-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <p className="max-w-sm text-sm text-slate-600"><b className="text-slate-900">Clear all data.</b> Removes every project and entry so you can start fresh. Partners and company details are kept.</p>
                <Button variant="secondary" onClick={() => setConfirm("empty")}><Eraser className="size-4" /> Clear all data</Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <p className="max-w-sm text-sm text-slate-600"><b className="text-slate-900">Load sample data.</b> Fills the app with 7 example projects to see how it looks when in use. Replaces your entries.</p>
                <Button variant="secondary" onClick={() => setConfirm("sample")}><Database className="size-4" /> Load sample data</Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
      {partnerForm && <PartnerForm partner={partnerForm.partner} onClose={() => setPartnerForm(null)} />}
      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          reset(confirm ?? "empty");
          toast(confirm === "sample" ? "Sample data loaded" : "All data cleared");
          setTimeout(() => window.location.reload(), 300);
        }}
        title={confirm === "sample" ? "Load sample data?" : "Clear all data?"}
        message={confirm === "sample" ? "Your own entries in this browser will be replaced by the sample projects." : "Every project, payment, ledger entry, expense and withdrawal in this browser will be deleted."}
        confirmLabel={confirm === "sample" ? "Load sample data" : "Clear all data"}
      />
    </>
  );
}

/** Add or remove site expense categories. Categories already used by an expense cannot be removed. */
function ExpenseCategoriesCard() {
  const { data, updateSettings } = useStore();
  const toast = useToast();
  const categories = useExpenseCategories();
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const own = data.settings.expenseCategories ?? categories.filter((c) => c !== MARKET_PURCHASE);
  const used = (c: string) => data.expenses.filter((e) => e.category === c).length;
  const add = () => {
    const n = name.trim().replace(/\s+/g, " ");
    if (!n) return setError("Type a name");
    if (categories.some((c) => c.toLowerCase() === n.toLowerCase())) return setError("This category already exists");
    updateSettings({ expenseCategories: [...own, n] });
    setName("");
    toast(`Category "${n}" added`);
  };
  return (
    <Card>
      <CardHeader title="Expense categories" description="Used when adding a site expense. A category already used by an expense cannot be removed." />
      <div className="space-y-4 p-5">
        <ul className="flex flex-wrap gap-2">
          {categories.map((c) => {
            const n = used(c);
            const locked = c === MARKET_PURCHASE || n > 0;
            return (
              <li key={c} className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-1 pr-1.5 pl-3 text-sm text-slate-800">
                {c}
                {n > 0 && <span className="text-xs text-slate-500">({n})</span>}
                <button
                  type="button"
                  disabled={locked}
                  aria-label={`Remove category ${c}`}
                  title={c === MARKET_PURCHASE ? "Built-in, used by the Material page" : n > 0 ? `Used by ${n} expenses` : "Remove"}
                  onClick={() => {
                    updateSettings({ expenseCategories: own.filter((x) => x !== c) });
                    toast(`Category "${c}" removed`);
                  }}
                  className="flex size-5 items-center justify-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
        <form
          className="flex flex-wrap items-start gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <div className="min-w-0 flex-1">
            <Input aria-label="New category" value={name} invalid={Boolean(error)} onChange={(e) => { setName(e.target.value); setError(undefined); }} placeholder="New category, e.g. Security, Water tanker" />
            {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
          </div>
          <Button type="submit"><Plus className="size-4" /> Add category</Button>
        </form>
      </div>
    </Card>
  );
}

/** Add or remove units for material items (Ton, Bags, Feet…). Units already used on an item cannot be removed. */
function UnitsCard() {
  const { data, updateSettings } = useStore();
  const toast = useToast();
  const units = useUnits();
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const own = data.settings.units ?? [...UNITS];
  const used = (u: string) => [...data.ledger, ...data.expenses].filter((e) => e.items?.some((i) => i.unit === u)).length;
  const add = () => {
    const n = name.trim().replace(/\s+/g, " ");
    if (!n) return setError("Type a name");
    if (units.some((u) => u.toLowerCase() === n.toLowerCase())) return setError("This unit already exists");
    updateSettings({ units: [...own, n] });
    setName("");
    toast(`Unit "${n}" added`);
  };
  return (
    <Card>
      <CardHeader title="Units" description="Used for material items (quantity). A unit already used on an item cannot be removed." />
      <div className="space-y-4 p-5">
        <ul className="flex flex-wrap gap-2">
          {units.map((u) => {
            const n = used(u);
            const locked = u === "Ton" || u === "Kg" || u === "Nos" || n > 0;
            return (
              <li key={u} className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-1 pr-1.5 pl-3 text-sm text-slate-800">
                {u}
                {n > 0 && <span className="text-xs text-slate-500">({n})</span>}
                <button
                  type="button"
                  disabled={locked}
                  aria-label={`Remove unit ${u}`}
                  title={n > 0 ? `Used by ${n} entries` : locked ? "Built-in" : "Remove"}
                  onClick={() => {
                    updateSettings({ units: own.filter((x) => x !== u) });
                    toast(`Unit "${u}" removed`);
                  }}
                  className="flex size-5 items-center justify-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
        <form
          className="flex flex-wrap items-start gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <div className="min-w-0 flex-1">
            <Input aria-label="New unit" value={name} invalid={Boolean(error)} onChange={(e) => { setName(e.target.value); setError(undefined); }} placeholder="New unit, e.g. Feet, Coil, Box" />
            {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
          </div>
          <Button type="submit"><Plus className="size-4" /> Add unit</Button>
        </form>
      </div>
    </Card>
  );
}
