"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Building2, ChevronDown, HardHat, LogOut, Menu, Search, Settings, Truck } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { todayIso } from "@/lib/dates";
import { formatDate } from "@/lib/format";

function GlobalSearch() {
  const { data } = useStore();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    const has = (...s: (string | undefined)[]) => s.some((x) => x?.toLowerCase().includes(t));
    return [
      ...data.projects.filter((p) => has(p.name, p.code, p.location, p.clientName)).map((p) => ({ href: `/projects/${p.id}`, label: p.name, sub: `${p.code} · ${p.clientName}`, icon: Building2 })),
      ...data.vendors.filter((v) => has(v.name, v.phone, v.work)).map((v) => ({ href: `/vendors/${v.id}`, label: v.name, sub: "Vendor", icon: Truck })),
      ...data.contractors.filter((c) => has(c.name, c.phone, c.work)).map((c) => ({ href: `/contractors/${c.id}`, label: c.name, sub: "Contractor", icon: HardHat })),
    ].slice(0, 8);
  }, [q, data]);

  return (
    <div ref={box} className="relative hidden w-full max-w-md md:block">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) {
            router.push(results[0].href);
            setOpen(false);
            setQ("");
          }
        }}
        placeholder="Search projects, clients, vendors, contractors…"
        aria-label="Search everything"
        className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-sm placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
      />
      {open && q.trim().length >= 2 && (
        <div className="absolute top-11 right-0 left-0 z-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          {results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-slate-500">No matches for “{q}”.</p>
          ) : (
            <ul className="py-1">
              {results.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} onClick={() => { setOpen(false); setQ(""); }} className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-slate-50">
                    <r.icon className="size-4 text-slate-400" />
                    <span className="flex-1 truncate font-medium text-slate-800">{r.label}</span>
                    <span className="text-xs text-slate-500">{r.sub}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { session } = useStore();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);
  const initials = session.name.split(" ").map((s) => s[0]).slice(0, 2).join("");

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="flex items-center gap-2 rounded-lg py-1 pr-1.5 pl-1 hover:bg-slate-100">
        <span className="flex size-8 items-center justify-center rounded-full bg-brand-700 text-xs font-semibold text-white">{initials}</span>
        <span className="hidden text-left leading-tight sm:block">
          <span className="block text-sm font-medium text-slate-900">{session.name}</span>
          <span className="block text-xs text-slate-500">Administrator</span>
        </span>
        <ChevronDown className="size-4 text-slate-400" />
      </button>
      {open && (
        <div role="menu" className="absolute top-12 right-0 z-40 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-medium text-slate-900">{session.name}</p>
            <p className="truncate text-xs text-slate-500">{session.email}</p>
          </div>
          <Link href="/settings" role="menuitem" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <Settings className="size-4 text-slate-400" /> Settings
          </Link>
          <button type="button" role="menuitem" onClick={() => router.push("/login")} className="flex w-full items-center gap-2.5 border-t border-slate-100 px-4 py-2 text-left text-sm text-red-700 hover:bg-red-50">
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function Topbar({ onMenu }: { onMenu: () => void }) {
  return (
    <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <button type="button" onClick={onMenu} aria-label="Open menu" className="-ml-1 rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden">
          <Menu className="size-5" />
        </button>
        <Link href="/" className="font-semibold text-slate-900 md:hidden">Rohan Construction</Link>
        <GlobalSearch />
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-sm text-slate-500 xl:inline" suppressHydrationWarning>{formatDate(todayIso())}</span>
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
