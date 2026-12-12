import { BarChart3, Package, Building2, HandCoins, HardHat, LayoutDashboard, Receipt, Settings, Truck, Wallet, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV: { section?: string; items: NavItem[] }[] = [
  { items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }] },
  {
    section: "Sites",
    items: [
      { href: "/projects", label: "Projects", icon: Building2 },
      { href: "/payments", label: "Client Payments", icon: Wallet },
    ],
  },
  {
    section: "Ledgers",
    items: [
      { href: "/material", label: "Material", icon: Package },
      { href: "/vendors", label: "Vendors", icon: Truck },
      { href: "/contractors", label: "Contractors", icon: HardHat },
    ],
  },
  {
    section: "Money out",
    items: [
      { href: "/expenses", label: "Site Expenses", icon: Receipt },
      { href: "/withdrawals", label: "Partner Withdrawals", icon: HandCoins },
    ],
  },
  {
    section: "More",
    items: [
      { href: "/reports", label: "Reports", icon: BarChart3 },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export const ALL_NAV = NAV.flatMap((g) => g.items);

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
