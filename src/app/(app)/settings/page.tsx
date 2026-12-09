"use client";

import { useState } from "react";
import { Plus, RotateCcw } from "lucide-react";
import { useStore } from "@/lib/store";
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

type F = Record<keyof AppSettings, string>;

export default function SettingsPage() {
  const { data, updateSettings, remove, reset } = useStore();
  const toast = useToast();
  const [partnerForm, setPartnerForm] = useState<{ partner?: Partner } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const { bind, errors, handleSubmit } = useForm<F>({ ...data.settings }, (v) => {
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
      <PageHeader title="Settings" description="Company details, partners and demo data" />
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

          <Card>
            <CardHeader title="Demo data" description="Everything you add is saved in this browser only, until the real database is built in Stage 2." />
            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
              <p className="text-sm text-slate-600">Undo all your changes and load the original sample data.</p>
              <Button variant="secondary" onClick={() => setConfirm(true)}><RotateCcw className="size-4" /> Reset demo data</Button>
            </div>
          </Card>
        </div>
      </div>
      {partnerForm && <PartnerForm partner={partnerForm.partner} onClose={() => setPartnerForm(null)} />}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          reset();
          toast("Demo data restored");
          setTimeout(() => window.location.reload(), 300);
        }}
        title="Reset demo data?"
        message="All entries you added or changed in this browser will be lost."
        confirmLabel="Reset"
      />
    </>
  );
}
