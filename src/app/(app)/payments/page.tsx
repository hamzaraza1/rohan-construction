"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { financials, sum } from "@/lib/calculations";
import { DEMO_TODAY } from "@/lib/mock-data";
import { formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, StatCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ClientPaymentsTable } from "@/components/domain/tables";
import { ClientPaymentForm } from "@/components/forms/forms";

export default function PaymentsPage() {
  const { data } = useStore();
  const [form, setForm] = useState(false);
  const f = useMemo(() => financials(data), [data]);
  const month = sum(data.clientPayments.filter((c) => c.date.startsWith(DEMO_TODAY.slice(0, 7))), (c) => c.amount);
  return (
    <>
      <PageHeader title="Client payments" description="Money received from clients, by cash, bank transfer or cheque" actions={<Button onClick={() => setForm(true)}><Plus className="size-4" /> Record payment</Button>} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatCard label="Total received" value={formatMoney(f.received)} hint={`${data.clientPayments.length} payments`} tone="positive" />
        <StatCard label="This month" value={formatMoney(month)} />
        <StatCard label="Still to receive" value={formatMoney(f.clientDue)} hint="Contract amounts not yet received" tone="warning" className="col-span-2 lg:col-span-1" />
      </div>
      <Card><ClientPaymentsTable /></Card>
      {form && <ClientPaymentForm onClose={() => setForm(false)} />}
    </>
  );
}
