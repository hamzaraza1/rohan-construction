"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { paidOf, sum, unpaidOf } from "@/lib/calculations";
import { MARKET_PURCHASE } from "@/lib/mock-data";
import { formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardHeader, StatCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/Tabs";
import { FilterSelect } from "@/components/ui/DataTable";
import { MaterialSummary, MaterialTable } from "@/components/domain/tables";
import { AddMaterialForm } from "@/components/forms/forms";

/** All material coming to the sites, from vendors and from the market. */
export default function MaterialPage() {
  const { data } = useStore();
  const [site, setSite] = useState("");
  const [tab, setTab] = useState<"entries" | "totals">("entries");
  const [form, setForm] = useState(false);

  const s = useMemo(() => {
    const vendor = data.ledger.filter((e) => e.partyType === "VENDOR" && e.items?.length && (!site || e.projectId === site));
    const market = data.expenses.filter((e) => e.category === MARKET_PURCHASE && (!site || e.projectId === site));
    return {
      vendor: sum(vendor, (e) => e.amount),
      market: sum(market, (e) => e.amount),
      paid: sum(vendor, paidOf) + sum(market, (e) => e.amount),
      unpaid: sum(vendor, unpaidOf),
      count: vendor.length + market.length,
    };
  }, [data, site]);

  return (
    <>
      <PageHeader
        title="Material"
        description="Everything that came to each site, from vendors or bought from the market"
        actions={<Button onClick={() => setForm(true)}><Plus className="size-4" /> Add material</Button>}
      />
      <div className="mb-4">
        <FilterSelect label="Site" value={site} onChange={setSite} className="h-10 min-w-64">
          <option value="">All sites</option>
          {data.projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
        </FilterSelect>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Total material" value={formatMoney(s.vendor + s.market)} hint={`${s.count} entries`} tone="brand" />
        <StatCard label="From vendors" value={formatMoney(s.vendor)} />
        <StatCard label="From market" value={formatMoney(s.market)} />
        <StatCard label="Unpaid to vendors" value={formatMoney(s.unpaid)} hint={`Paid ${formatMoney(s.paid)}`} tone={s.unpaid > 0 ? "warning" : undefined} />
      </div>

      <Tabs className="mt-6 mb-4" value={tab} onChange={setTab} tabs={[{ value: "entries", label: "Entries", count: s.count }, { value: "totals", label: "Totals by item" }]} />

      {tab === "entries" ? (
        <Card><MaterialTable key={site} projectId={site || undefined} /></Card>
      ) : (
        <Card>
          <CardHeader title="Material received" description="Total quantity of each item, from vendors and the market" />
          <MaterialSummary key={site} projectId={site || undefined} withMarket />
        </Card>
      )}
      {form && <AddMaterialForm projectId={site || undefined} onClose={() => setForm(false)} />}
    </>
  );
}
