"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { useStore } from "@/lib/store";
import { Card, CardHeader } from "@/components/ui/Card";
import { cn } from "@/lib/cn";

/** Step-by-step guide shown on the dashboard until the basic entries exist. */
export function GettingStarted({ onNewProject }: { onNewProject: () => void }) {
  const { data } = useStore();
  const steps = [
    { title: "Check partner names", text: "Settings → Partners. Fix names and share % before recording withdrawals.", done: false, optional: true, href: "/settings" },
    { title: "Create your first project", text: "Project name, client, site location and contract amount.", done: data.projects.length > 0, onClick: onNewProject },
    { title: "Add vendors and contractors", text: "Who supplies material (vendors) and who does the work (contractors).", done: data.vendors.length > 0 && data.contractors.length > 0, href: data.vendors.length ? "/contractors" : "/vendors" },
    { title: "Record a client payment", text: "Money received from the client for the project.", done: data.clientPayments.length > 0, href: "/payments" },
    { title: "Add a vendor payment and a contractor bill", text: "Vendor: Add payment with the material details (steel, cement…). Contractor: Add bill / Add payment on a site, and the balance updates itself.", done: data.ledger.some((e) => e.partyType === "VENDOR") && data.ledger.some((e) => e.partyType === "CONTRACTOR"), href: "/vendors" },
    { title: "Add a site expense", text: "Small costs like transport, fuel, daily labour or tea.", done: data.expenses.length > 0, href: "/expenses" },
    { title: "See the project hisaab", text: "Open the project to see received, spent, cash in hand and what is still payable.", done: false, optional: true, href: data.projects[0] ? `/projects/${data.projects[0].id}` : "/projects" },
  ];
  const required = steps.filter((s) => !s.optional);
  const done = required.filter((s) => s.done).length;
  if (done === required.length) return null;
  const next = steps.find((s) => !s.done && !s.optional);

  return (
    <Card className="mb-6 border-accent-400">
      <CardHeader title="Getting started" description={`${done} of ${required.length} steps done. Follow these in order to enter your first project.`} />
      <ol className="divide-y divide-slate-100">
        {steps.map((s, i) => {
          const isNext = s === next;
          const body = (
            <>
              {s.done ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" /> : <Circle className={cn("mt-0.5 size-5 shrink-0", isNext ? "text-accent-500" : "text-slate-300")} />}
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm font-medium", s.done ? "text-slate-400 line-through" : "text-slate-900")}>
                  {i + 1}. {s.title} {s.optional && <span className="text-xs font-normal text-slate-400">(optional)</span>}
                </span>
                <span className="block text-xs text-slate-500">{s.text}</span>
              </span>
              {!s.done && <ArrowRight className={cn("mt-0.5 size-4 shrink-0", isNext ? "text-brand-700" : "text-slate-300")} />}
            </>
          );
          const cls = cn("flex w-full items-start gap-3 px-5 py-3 text-left", isNext ? "bg-accent-50/60 hover:bg-accent-50" : "hover:bg-slate-50");
          return <li key={s.title}>{s.onClick ? <button type="button" onClick={s.onClick} className={cls}>{body}</button> : <Link href={s.href!} className={cls}>{body}</Link>}</li>;
        })}
      </ol>
    </Card>
  );
}
