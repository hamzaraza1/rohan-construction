"use client";

import { useMemo, useState } from "react";
import { Plus, ShoppingCart } from "lucide-react";
import { useExpenseCategories, useStore } from "@/lib/store";
import { sum } from "@/lib/calculations";
import { MARKET_PURCHASE } from "@/lib/mock-data";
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
  const [form, setForm] = useState<false | "expense" | "market">(false);
  const categories = useExpenseCategories();
  const total = sum(data.expenses, (e) => e.amount);
  const month = sum(data.expenses.filter((e) => e.date.startsWith(todayIso().slice(0, 7))), (e) => e.amount);
  const market = data.expenses.filter((e) => e.category === MARKET_PURCHASE);
  const byCat = useMemo(() => categories.map((c) => ({ name: c, value: sum(data.expenses.filter((e) => e.category === c), (e) => e.amount) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value), [data.expenses, categories]);
  return (
    <>
      <PageHeader title="Site expenses" description="Site costs outside the vendor and contractor ledgers: market purchases (membrane sheet, charpai, cooler…), transport, fuel, daily labour, misc."
        actions={
          <>
            <Button variant="secondary" onClick={() => setForm("market")}><ShoppingCart className="size-4" /> Market purchase</Button>
            <Button onClick={() => setForm("expense")}><Plus className="size-4" /> Add expense</Button>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatCard label="Total site expenses" value={formatMoney(total)} hint={`${data.expenses.length} entries`} tone="brand" />
        <StatCard label="This month" value={formatMoney(month)} />
        <StatCard label="Market purchases" value={formatMoney(sum(market, (e) => e.amount))} hint={`${market.length} purchases, bought direct for sites`} className="col-span-2 lg:col-span-1" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2"><ExpensesTable /></Card>
        <Card className="self-start">
          <CardHeader title="By category" description="All projects" />
          <div className="p-3"><CategoryBarChart data={byCat} /></div>
        </Card>
      </div>
      {form && <ExpenseForm category={form === "market" ? MARKET_PURCHASE : undefined} onClose={() => setForm(false)} />}
    </>
  );
}
