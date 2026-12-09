"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { sum } from "@/lib/calculations";
import { EXPENSE_CATEGORIES } from "@/lib/mock-data";
import { todayIso } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardHeader, StatCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { CategoryBarChart } from "@/components/charts/Charts";
import { ExpensesTable } from "@/components/domain/tables";
import { ExpenseForm } from "@/components/forms/forms";

export default function ExpensesPage() {
  const { data } = useStore();
  const [form, setForm] = useState(false);
  const total = sum(data.expenses, (e) => e.amount);
  const month = sum(data.expenses.filter((e) => e.date.startsWith(todayIso().slice(0, 7))), (e) => e.amount);
  const misc = sum(data.expenses.filter((e) => e.category === "Miscellaneous"), (e) => e.amount);
  const byCat = useMemo(() => EXPENSE_CATEGORIES.map((c) => ({ name: c, value: sum(data.expenses.filter((e) => e.category === c), (e) => e.amount) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value), [data.expenses]);
  return (
    <>
      <PageHeader title="Site expenses" description="Small site costs outside the vendor and contractor ledgers: transport, fuel, daily labour, misc." actions={<Button onClick={() => setForm(true)}><Plus className="size-4" /> Add expense</Button>} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatCard label="Total site expenses" value={formatMoney(total)} hint={`${data.expenses.length} entries`} tone="brand" />
        <StatCard label="This month" value={formatMoney(month)} />
        <StatCard label="Miscellaneous" value={formatMoney(misc)} hint="Items without a fixed category" className="col-span-2 lg:col-span-1" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2"><ExpensesTable /></Card>
        <Card className="self-start">
          <CardHeader title="By category" description="All projects" />
          <div className="p-3"><CategoryBarChart data={byCat} /></div>
        </Card>
      </div>
      {form && <ExpenseForm onClose={() => setForm(false)} />}
    </>
  );
}
