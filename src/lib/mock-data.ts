import { itemAmount } from "./format";
// Data for the Stage 1 frontend: an empty start, or deterministic sample data
// (same output every time) that can be loaded from Settings.

import type { BillItem, ClientPayment, DataState, Expense, LedgerEntry, Party, PartyType, PaymentMethod, Project, Withdrawal } from "./types";

/** Sample data is generated up to this date. */
export const DEMO_TODAY = "2026-12-09";

/** Things bought straight from the market for one site (no vendor ledger). */
export const MARKET_PURCHASE = "Market purchase";

export const EXPENSE_CATEGORIES = [
  MARKET_PURCHASE,
  "Transport / cartage",
  "Daily labour",
  "Machinery rent",
  "Electricity & water",
  "Fuel",
  "Site staff",
  "Food & tea",
  "Government fees",
  "Miscellaneous",
] as const;

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PROJECTS: Omit<Project, "id">[] = [
  { code: "RC-2401", name: "Model Town Renovation", clientName: "Dr. Farhan Siddiqui", clientPhone: "0300-4412876", location: "Block C, Model Town, Lahore", contractAmount: 11_500_000, startDate: "2025-01-06", endDate: "2025-09-30", status: "COMPLETED" },
  { code: "RC-2501", name: "DHA Phase 6 House", clientName: "Imran Qureshi", clientPhone: "0321-8890342", location: "Plot 214, Sector D, DHA Phase 6, Lahore", contractAmount: 45_000_000, startDate: "2025-08-04", status: "ACTIVE" },
  { code: "RC-2502", name: "Bahria Town Villa", clientName: "Saima Khalid", clientPhone: "0333-4120977", location: "Overseas B, Bahria Town, Lahore", contractAmount: 28_000_000, startDate: "2025-11-17", status: "ACTIVE" },
  { code: "RC-2503", name: "Johar Town Plaza", clientName: "Ali Traders (Pvt) Ltd", clientPhone: "042-35310044", location: "Main Boulevard, Johar Town, Lahore", contractAmount: 62_000_000, startDate: "2025-04-07", status: "ACTIVE" },
  { code: "RC-2504", name: "Askari 11 House", clientName: "Maj. (R) Tariq Mehmood", clientPhone: "0300-8456120", location: "Sector B, Askari 11, Lahore", contractAmount: 19_500_000, startDate: "2026-02-09", status: "ON_HOLD" },
  { code: "RC-2601", name: "Gulberg Office Fit-out", clientName: "Nadeem Akhtar", clientPhone: "0345-7712309", location: "MM Alam Road, Gulberg III, Lahore", contractAmount: 34_000_000, startDate: "2026-05-11", status: "ACTIVE" },
  { code: "RC-2602", name: "Valencia Town House", clientName: "Usman Ghani", clientPhone: "0302-6619043", location: "Block A, Valencia Town, Lahore", contractAmount: 22_000_000, startDate: "2026-11-23", status: "PLANNING" },
];

const VENDORS: Omit<Party, "id">[] = [
  { name: "Ittefaq Steel Traders", phone: "0300-4250117", work: "Steel / sarya", address: "Badami Bagh, Lahore", isActive: true },
  { name: "Al-Madina Cement Store", phone: "0321-4418820", work: "Cement", address: "Ferozepur Road, Lahore", isActive: true },
  { name: "Chaudhry Bricks Bhatta", phone: "0301-7745102", work: "Bricks", address: "Raiwind Road, Lahore", isActive: true },
  { name: "Ravi Sand & Crush", phone: "0333-9011234", work: "Sand, crush, bajri", address: "Thokar Niaz Baig, Lahore", isActive: true },
  { name: "Pak Tiles & Sanitary", phone: "0322-4501876", work: "Tiles, marble, sanitary", address: "Shadman Market, Lahore", isActive: true },
  { name: "Shah Electric Store", phone: "0300-8874510", work: "Wiring, switches, fittings", address: "Hall Road, Lahore", isActive: true },
  { name: "Hafiz Timber Market", phone: "0345-4410298", work: "Wood, doors, shuttering ply", address: "Timber Market, Ravi Road, Lahore", isActive: true },
  { name: "Lahore Paint House", phone: "0331-4027715", work: "Paint, putty, polish", address: "Ichhra, Lahore", isActive: false },
];

const CONTRACTORS: Omit<Party, "id">[] = [
  { name: "Ustad Muhammad Akram", phone: "0300-4987612", work: "Grey structure (mistri)", isActive: true },
  { name: "Rafiq Shuttering Services", phone: "0321-6650981", work: "Shuttering", isActive: true },
  { name: "Iqbal Steel Fixer", phone: "0306-4471209", work: "Steel fixing", isActive: true },
  { name: "Javed Electric Works", phone: "0333-4712206", work: "Electrical", isActive: true },
  { name: "Bashir Plumbing", phone: "0302-4415660", work: "Plumbing", isActive: true },
  { name: "Nasir Tile Fixer", phone: "0345-7709431", work: "Tile & marble fixing", isActive: true },
  { name: "Anwar Paint Contractor", phone: "0311-4123399", work: "Paint & polish", isActive: true },
];

// What each vendor delivers: [item, size, unit, rate, typical quantity].
type ItemSpec = [string, string, string, number, number];
const MARKET_ITEMS: ItemSpec[] = [
  ["Membrane sheet", "Waterproofing", "Rolls", 6_500, 4],
  ["Charpai", "", "Nos", 3_500, 4],
  ["Water cooler", "45 litre", "Nos", 9_500, 1],
  ["Layout accessories", "Thread, chalk, pegs", "Lot", 4_500, 1],
  ["Plastic drum", "200 litre", "Nos", 2_800, 2],
];

const VENDOR_ITEMS: ItemSpec[][] = [
  [["Steel", "10mm (60 grade)", "Ton", 268_000, 1.5], ["Steel", "12mm (60 grade)", "Ton", 265_000, 2.5], ["Steel", "16mm (60 grade)", "Ton", 262_000, 2], ["Steel", "20mm (60 grade)", "Ton", 262_000, 1.5]],
  [["Cement", "OPC, DG Khan", "Bags", 1_430, 300], ["Cement", "OPC, Lucky", "Bags", 1_450, 200], ["White cement", "Maple Leaf", "Bags", 2_400, 30]],
  [["Bricks", "A-class", "Nos", 17, 15_000], ["Bricks", "B-class", "Nos", 14, 8_000]],
  [["Sand", "Ravi", "Trolley", 26_000, 3], ["Sand", "Chenab", "Dumper", 48_000, 2], ["Crush", "1/2 inch", "Cft", 140, 900], ["Crush", "3/4 inch", "Cft", 135, 700]],
  [["Floor tiles", "24x24 porcelain", "Sq ft", 260, 1_800], ["Wall tiles", "12x24 glossy", "Sq ft", 210, 1_200], ["Marble", "Ziarat white", "Sq ft", 620, 600], ["Bath fittings", "Master bath", "Set", 145_000, 2]],
  [["Wire", "7/29 Pakistan Cables", "Rft", 95, 2_500], ["Conduit pipe", "3/4 inch", "Nos", 260, 300], ["Switches & sockets", "Clipsal", "Lot", 85_000, 1]],
  [["Shuttering ply", "8x4, 18mm", "Sheets", 4_300, 50], ["Bamboo / balli", "12 ft", "Nos", 650, 200], ["Main door", "Deodar", "Set", 185_000, 1]],
  [["Paint", "Weather Sheet, ICI", "Litre", 1_150, 180], ["Putty", "Wall putty", "Kg", 120, 800], ["Polish", "Melamine", "Litre", 1_400, 40]],
];

// Which vendors / contractors are busy in each part of a project (0 = start, 1 = end).
const VENDOR_PHASE: [number, number][] = [[0, 0.6], [0, 0.85], [0.05, 0.7], [0, 0.8], [0.6, 1], [0.35, 0.9], [0, 0.95], [0.75, 1]];
const CONTRACTOR_PHASE: [number, number][] = [[0, 0.7], [0, 0.55], [0, 0.6], [0.35, 0.95], [0.35, 0.95], [0.6, 1], [0.75, 1]];
const CONTRACTOR_WORK = [
  ["Brick work, ground floor", "Brick work, first floor", "Plaster work", "Boundary wall"],
  ["Slab shuttering", "Column & beam shuttering", "Roof slab shuttering"],
  ["Slab steel binding", "Column steel fixing", "Beam & lintel steel"],
  ["Conduit & wiring", "DB & final fittings"],
  ["Water supply lines", "Drainage & sewerage", "Bath fittings installation"],
  ["Floor tiling", "Bath & kitchen tiles", "Marble stairs"],
  ["Putty & primer", "Final paint coat", "Wood polish"],
];

const PARTNERS = [
  { id: "pa1", name: "Hamza Raza", phone: "0300-4000111", sharePercent: 40 },
  { id: "pa2", name: "Bilal Ahmed", phone: "0321-4000222", sharePercent: 35 },
  { id: "pa3", name: "Usman Tariq", phone: "0333-4000333", sharePercent: 25 },
];

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const round = (n: number, to = 1000) => Math.max(to, Math.round(n / to) * to);

function months(from: string, to: string) {
  const out: { y: number; m: number }[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const ey = Number(to.slice(0, 4));
  const em = Number(to.slice(5, 7));
  while (y < ey || (y === ey && m <= em)) {
    out.push({ y, m });
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export const DEFAULT_SETTINGS: DataState["settings"] = {
  companyName: "Rohan Construction",
  phone: "042-35700123",
  address: "Office 12, Commercial Area, DHA Phase 5, Lahore",
  adminName: "Hamza Raza",
  adminEmail: "hamza@rohanconstruction.pk",
};

/** A clean start: no projects or entries. Partners are kept so withdrawals can be recorded (edit them in Settings). */
export function createEmptyData(): DataState {
  return { projects: [], clientPayments: [], vendors: [], contractors: [], ledger: [], expenses: [], partners: PARTNERS.map((p) => ({ ...p })), withdrawals: [], settings: { ...DEFAULT_SETTINGS } };
}

export function createMockData(): DataState {
  const rand = mulberry32(20261209);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  const between = (a: number, b: number) => a + rand() * (b - a);
  let seq = 0;
  const id = (p: string) => `${p}${(++seq).toString(36)}`;

  const projects: Project[] = PROJECTS.map((p, i) => ({ ...p, id: `p${i + 1}` }));
  const vendors: Party[] = VENDORS.map((v, i) => ({ ...v, id: `v${i + 1}` }));
  const contractors: Party[] = CONTRACTORS.map((c, i) => ({ ...c, id: `c${i + 1}` }));

  const clientPayments: ClientPayment[] = [];
  const ledger: LedgerEntry[] = [];
  const expenses: Expense[] = [];
  const withdrawals: Withdrawal[] = [];

  const method = (): PaymentMethod => (rand() < 0.55 ? "BANK_TRANSFER" : rand() < 0.75 ? "CASH" : "CHEQUE");
  const ref = (m: PaymentMethod) => (m === "BANK_TRANSFER" ? `IBFT-${Math.floor(between(100000, 999999))}` : m === "CHEQUE" ? `CHQ ${Math.floor(between(10000000, 99999999))}` : undefined);

  for (const p of projects) {
    if (p.status === "PLANNING") {
      // Just signed: advance received, nothing built yet.
      clientPayments.push({ id: id("cp"), projectId: p.id, date: "2026-11-25", amount: round(p.contractAmount * 0.2, 50_000), method: "BANK_TRANSFER", reference: "IBFT-551902", note: "Booking advance" });
      ledger.push({ id: id("l"), partyType: "VENDOR", partyId: "v1", projectId: p.id, date: "2026-12-02", kind: "PAYMENT", amount: 500_000, description: "Advance for steel booking", advance: true, method: "BANK_TRANSFER", reference: "IBFT-551977" });
      expenses.push({ id: id("e"), projectId: p.id, date: "2026-11-28", category: "Government fees", description: "Map approval fee, LDA", amount: 145_000, method: "BANK_TRANSFER", paidTo: "LDA" });
      continue;
    }

    const lastDate = p.endDate ?? (p.status === "ON_HOLD" ? "2026-08-31" : DEMO_TODAY);
    const ms = months(p.startDate, lastDate);
    const plannedMonths = p.status === "COMPLETED" ? ms.length : Math.round(p.contractAmount / 2_600_000) + 6;
    const budget = (p.contractAmount * 0.8) / plannedMonths;
    const owed: Record<string, number> = {}; // `${type}:${partyId}` -> unpaid bills on this site

    const dayIn = (y: number, m: number, lo = 1, hi = 28) => {
      // In the current month, stay on or before the last date (today).
      const last = lastDate.startsWith(iso(y, m, 1).slice(0, 8)) ? Number(lastDate.slice(8, 10)) : 28;
      const top = Math.min(hi, last);
      const bottom = lo > top ? 1 : lo;
      return iso(y, m, Math.floor(between(bottom, top + 1)));
    };

    // Booking advance from client.
    clientPayments.push({ id: id("cp"), projectId: p.id, date: dayIn(ms[0].y, ms[0].m, 1, 5), amount: round(p.contractAmount * 0.2, 50_000), method: "BANK_TRANSFER", reference: ref("BANK_TRANSFER"), note: "Advance on signing" });
    // Advance to steel vendor before the first delivery.
    const steelAdvance = round(budget * 0.25, 50_000);
    let advanceLeft = steelAdvance;
    ledger.push({ id: id("l"), partyType: "VENDOR", partyId: "v1", projectId: p.id, date: dayIn(ms[0].y, ms[0].m, 3, 6), kind: "PAYMENT", amount: steelAdvance, description: "Advance for steel booking", advance: true, method: "BANK_TRANSFER", reference: ref("BANK_TRANSFER") });

    ms.forEach(({ y, m }, mi) => {
      const progress = mi / plannedMonths;
      let spent = 0;
      const bill = (type: PartyType, partyId: string, description: string, amount: number, items?: BillItem[]) => {
        const a = items ? items.reduce((t, it) => t + itemAmount(it), 0) : round(amount);
        if (type === "VENDOR") {
          // Vendors: one simple payment entry with what was bought.
          const mt = method();
          const date = dayIn(y, m, 2, 26);
          const billNo = `${Math.floor(between(1000, 9999))}`;
          // Recent material is sometimes still unpaid.
          // First steel deliveries are settled from the advance.
          if (partyId === "v1" && advanceLeft >= a) {
            advanceLeft -= a;
            ledger.push({ id: id("l"), partyType: type, partyId, projectId: p.id, date, kind: "PAYMENT", amount: a, description, items, billNo, fromAdvance: true });
            return;
          }
          const unpaid = date >= "2026-10-15" && Number(billNo) % 3 === 0;
          ledger.push({ id: id("l"), partyType: type, partyId, projectId: p.id, date, kind: "PAYMENT", amount: a, description, items, billNo, ...(unpaid ? { unpaid: true } : { method: mt, reference: ref(mt) }) });
          if (!unpaid) spent += a;
          return;
        }
        ledger.push({ id: id("l"), partyType: type, partyId, projectId: p.id, date: dayIn(y, m, 2, 20), kind: "BILL", amount: a, description });
        owed[`${type}:${partyId}`] = (owed[`${type}:${partyId}`] ?? 0) + a;
      };

      VENDOR_PHASE.forEach(([a, b], vi) => {
        if (progress < a || progress > b || rand() < 0.35) return;
        const scale = between(0.7, 1.3) * (budget / 2_400_000);
        const specs = VENDOR_ITEMS[vi];
        const first = pick(specs);
        const chosen = rand() < 0.4 ? [first, pick(specs.filter((x) => x !== first))] : [first];
        const items: BillItem[] = chosen.map(([name, size, unit, rate, q]) => {
          const raw = q * scale;
          const quantity = unit === "Ton" ? Math.max(0.5, Math.round(raw * 2) / 2) : unit === "Set" || unit === "Lot" ? Math.max(1, Math.round(raw)) : Math.max(1, Math.round(raw / 10) * 10);
          // Steel is bought by the ton but priced per kg.
          return unit === "Ton" ? { name, size, unit, rate: rate / 1000, rateUnit: "Kg", quantity } : { name, size, unit, rate, quantity };
        });
        bill("VENDOR", vendors[vi].id, "", 0, items);
      });
      CONTRACTOR_PHASE.forEach(([a, b], ci) => {
        if (progress < a || progress > b || rand() < 0.3) return;
        bill("CONTRACTOR", contractors[ci].id, pick(CONTRACTOR_WORK[ci]), budget * between(0.06, 0.13));
      });

      // Pay most of what is owed, later in the month.
      for (const [key, due] of Object.entries(owed)) {
        if (due <= 0) continue;
        const [type, partyId] = key.split(":") as [PartyType, string];
        const final = p.status === "COMPLETED" && mi === ms.length - 1;
        if (!final && (due < 75_000 || rand() < 0.25)) continue;
        const amount = final ? due : Math.min(due, round(due * between(0.7, 1), 10_000));
        const mt = method();
        ledger.push({ id: id("l"), partyType: type, partyId, projectId: p.id, date: dayIn(y, m, 18, 28), kind: "PAYMENT", amount, description: final ? "Final settlement" : type === "VENDOR" ? "Payment against bills" : "Installment", method: mt, reference: ref(mt) });
        owed[key] = due - amount;
        spent += amount;
      }

      // Site expenses.
      const n = 3 + Math.floor(rand() * 4);
      for (let k = 0; k < n; k++) {
        const category = pick(EXPENSE_CATEGORIES);
        const amount = round(budget * between(0.008, 0.035), 500);
        const descs: Record<string, string[]> = {
          "Transport / cartage": ["Tractor trolley for material", "Loader rickshaw, 3 trips", "Mazda truck hire"],
          "Daily labour": ["Labour for site cleaning", "Extra labour for slab day", "Helpers, 6 days"],
          "Machinery rent": ["Concrete mixer rent", "Excavator, 1 day", "Vibrator & lift rent"],
          "Electricity & water": ["Temporary connection bill", "Water tanker x4"],
          Fuel: ["Generator diesel", "Mixer petrol"],
          "Site staff": ["Chowkidar salary", "Site supervisor salary"],
          "Food & tea": ["Tea and lunch for labour", "Slab day food"],
          "Government fees": ["Society NOC fee", "Inspection fee"],
          [MARKET_PURCHASE]: [],
          Miscellaneous: ["Tools & shovels", "Safety nets and tarpaulin", "Stationery and prints"],
        };
        if (category === MARKET_PURCHASE) {
          const it = pick(MARKET_ITEMS);
          const items: BillItem[] = [{ name: it[0], size: it[1] || undefined, unit: it[2], rate: it[3], quantity: it[4] }];
          const total = items.reduce((t, x) => t + itemAmount(x), 0);
          expenses.push({ id: id("e"), projectId: p.id, date: dayIn(y, m), category, description: "", items, amount: total, method: "CASH", paidTo: pick(["Shah Alam Market", "Hall Road", "Local hardware store", "Brandreth Road"]) });
          spent += total;
          continue;
        }
        expenses.push({ id: id("e"), projectId: p.id, date: dayIn(y, m), category, description: pick(descs[category]), amount, method: rand() < 0.8 ? "CASH" : "BANK_TRANSFER", paidTo: rand() < 0.4 ? pick(["Ali Goods Transport", "Site office", "Rashid Machinery", "Local shop"]) : undefined });
        spent += amount;
      }

      // Client keeps funding the work (a little ahead of spending), up to the contract amount.
      const received = clientPayments.filter((c) => c.projectId === p.id).reduce((s, c) => s + c.amount, 0);
      if (mi > 0 && received < p.contractAmount) {
        const amount = Math.min(p.contractAmount - received, round(spent * between(0.95, 1.3), 50_000));
        if (amount > 0) {
          const mt: PaymentMethod = rand() < 0.75 ? "BANK_TRANSFER" : "CHEQUE";
          clientPayments.push({ id: id("cp"), projectId: p.id, date: dayIn(y, m, 1, 12), amount, method: mt, reference: ref(mt), note: `Installment ${mi}` });
        }
      }

      // Partner withdrawals every few months.
      if (mi > 1 && mi % 3 === 1) {
        const pa = pick(PARTNERS);
        withdrawals.push({ id: id("w"), partnerId: pa.id, projectId: p.id, date: dayIn(y, m, 10, 28), amount: round(between(150_000, 600_000), 50_000), method: rand() < 0.5 ? "CASH" : "BANK_TRANSFER", note: pick(["Monthly draw", "Personal use", "Profit share on account"]) });
      }
    });

    // Completed projects are fully paid by the client.
    if (p.status === "COMPLETED") {
      const received = clientPayments.filter((c) => c.projectId === p.id).reduce((s, c) => s + c.amount, 0);
      if (received < p.contractAmount) clientPayments.push({ id: id("cp"), projectId: p.id, date: lastDate, amount: p.contractAmount - received, method: "BANK_TRANSFER", reference: ref("BANK_TRANSFER"), note: "Final payment on handover" });
    }
  }

  const byDate = <T extends { date: string }>(a: T[]) => a.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));

  return {
    projects,
    clientPayments: byDate(clientPayments),
    vendors,
    contractors,
    ledger: byDate(ledger),
    expenses: byDate(expenses),
    partners: PARTNERS,
    withdrawals: byDate(withdrawals),
    settings: { ...DEFAULT_SETTINGS },
  };
}
