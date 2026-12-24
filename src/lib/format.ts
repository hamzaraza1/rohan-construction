import type { EntryKind, PartyType, PaymentMethod, ProjectStatus, ProjectType } from "./types";

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = { WITH_MATERIAL: "With Material", LABOUR_RATE: "Labour rate" };

const money = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 0 });

export function formatMoney(n: number) {
  const v = Math.round(n * 100) / 100;
  return `${v < 0 ? "−" : ""}Rs. ${money.format(Math.abs(v))}`;
}

/** Short form for cards and charts: Rs. 4.25 Cr, Rs. 12.5 Lac. */
export function formatMoneyShort(n: number) {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 10_000_000) return `${sign}Rs. ${(a / 10_000_000).toFixed(2).replace(/\.?0+$/, "")} Cr`;
  if (a >= 100_000) return `${sign}Rs. ${(a / 100_000).toFixed(2).replace(/\.?0+$/, "")} Lac`;
  return formatMoney(n);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "09 Nov 2026" */
export function formatDate(iso?: string) {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}

export function formatMonth(ym: string) {
  const [y, m] = ym.split("-");
  return `${MONTHS[Number(m) - 1]} ${y.slice(2)}`;
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash",
  BANK_TRANSFER: "Bank transfer",
  CHEQUE: "Cheque",
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  PLANNING: "Planning",
  ACTIVE: "Active",
  ON_HOLD: "On hold",
  COMPLETED: "Completed",
};

export const PARTY_LABELS: Record<PartyType, { one: string; many: string; path: string; billLabel: string; workLabel: string }> = {
  VENDOR: { one: "Vendor", many: "Vendors", path: "/vendors", billLabel: "Material bill", workLabel: "Supplies" },
  CONTRACTOR: { one: "Contractor", many: "Contractors", path: "/contractors", billLabel: "Work bill", workLabel: "Work type" },
};

export const UNITS = ["Ton", "Kg", "Bags", "Nos", "Rolls", "Cft", "Sq ft", "Rft", "Trolley", "Dumper", "Sheets", "Litre", "Set", "Lot"] as const;

const qtyFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
export const formatQty = (n: number) => qtyFmt.format(n);

/** Rate units a quantity unit can be priced in, with how many rate-units make one quantity-unit. First is the default. */
export const RATE_UNITS: Record<string, { unit: string; factor: number }[]> = {
  Ton: [{ unit: "Kg", factor: 1000 }, { unit: "Ton", factor: 1 }],
};
export const defaultRateUnit = (unit: string) => RATE_UNITS[unit]?.[0].unit ?? unit;
const rateFactor = (unit: string, rateUnit?: string) => RATE_UNITS[unit]?.find((r) => r.unit === (rateUnit ?? unit))?.factor ?? 1;
/** quantity × rate, converting e.g. Ton to Kg when the rate is per Kg. */
export const itemAmount = (i: { quantity: number; unit: string; rate: number; rateUnit?: string }) => i.quantity * rateFactor(i.unit, i.rateUnit) * i.rate;
/** Quantity in the rate's unit, e.g. 2 Ton → 2000 (Kg). */
export const qtyInRateUnit = (i: { quantity: number; unit: string; rateUnit?: string }) => i.quantity * rateFactor(i.unit, i.rateUnit);

/** "Steel 12mm · 2.5 Ton" */
export const itemLabel = (i: { name: string; size?: string; quantity: number; unit: string }) => `${i.name}${i.size ? ` ${i.size}` : ""} · ${formatQty(i.quantity)} ${i.unit}`;

export const ENTRY_KIND_LABELS: Record<EntryKind, string> = { BILL: "Bill", PAYMENT: "Payment" };

/** What a contractor's rate is counted per. */
export const CONTRACT_RATE_UNITS = ["Sq ft", "Sq yard", "Running ft", "Cubic ft", "Day", "Month", "Floor", "Unit"] as const;

/** e.g. "Rs. 350 per Sq ft × 2,000 Sq ft" */
export function contractRateLabel(e: { rate?: number; rateUnit?: string; rateQty?: number }) {
  if (!e.rate) return "";
  const unit = e.rateUnit || "Sq ft";
  return `${formatMoney(e.rate)} per ${unit}` + (e.rateQty ? ` × ${formatQty(e.rateQty)} ${unit}` : "");
}
