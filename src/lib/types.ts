// Stage 1 data model (frontend only). Stage 2 turns these into database tables.

export type ProjectStatus = "PLANNING" | "ACTIVE" | "ON_HOLD" | "COMPLETED";
export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "CHEQUE";
/** Vendor = material supplier. Contractor = labour / work contractor. */
export type PartyType = "VENDOR" | "CONTRACTOR";
/** BILL = what we owe (material received / work done). PAYMENT = what we paid. */
export type EntryKind = "BILL" | "PAYMENT";

export interface AttachmentInfo {
  name: string;
  size: number;
}

/** WITH_MATERIAL: the company buys material and pays labour.
 *  LABOUR_RATE: the client buys material; the company is paid a labour rate per Sq ft of covered area. */
export type ProjectType = "WITH_MATERIAL" | "LABOUR_RATE";

export interface Project {
  id: string;
  code: string;
  name: string;
  clientName: string;
  clientPhone: string;
  location: string;
  contractAmount: number;
  startDate: string;
  endDate?: string;
  status: ProjectStatus;
  notes?: string;
  /** Missing = WITH_MATERIAL (projects made before the type existed). */
  type?: ProjectType;
  /** Labour rate projects: Rs. per Sq ft and covered area in Sq ft. */
  labourRate?: number;
  coveredArea?: number;
}

export interface ClientPayment {
  id: string;
  projectId: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  note?: string;
}

export interface Party {
  id: string;
  name: string;
  phone: string;
  /** Vendor: what they supply. Contractor: type of work. */
  work: string;
  address?: string;
  isActive: boolean;
}

/** One material line on a vendor bill, e.g. Steel · 12mm · 2.5 Ton × Rs. 270,000. */
export interface BillItem {
  name: string;
  /** Size / grade / brand, e.g. "12mm", "60 grade", "DG Khan OPC". */
  size?: string;
  quantity: number;
  unit: string;
  rate: number;
  /** Unit the rate is quoted in when it differs from `unit`, e.g. steel bought in Ton, rate per Kg. */
  rateUnit?: string;
}

/** One line in a vendor's or contractor's ledger for one site. */
export interface LedgerEntry {
  id: string;
  partyType: PartyType;
  partyId: string;
  projectId: string;
  date: string;
  kind: EntryKind;
  amount: number;
  description: string;
  /** Vendor bills: what material came. The bill amount is the total of these lines. */
  items?: BillItem[];
  /** Vendor's bill / challan number. */
  billNo?: string;
  /** Vendor entries only: material taken but not paid yet. Not counted as cash out until marked paid. */
  unpaid?: boolean;
  /** Vendor entries only: partly paid. How much of `amount` has been paid; the rest is unpaid. */
  paidAmount?: number;
  /** Vendor entries only: an advance given before material arrives (cash out, no material). */
  advance?: boolean;
  /** Vendor entries only: material settled from advance already given (no new cash out). */
  fromAdvance?: boolean;
  /** Contractor only: the agreed contract for this site (a BILL for the full amount). One per contractor per site. */
  contract?: boolean;
  /** Contract only: work NOT included in the contract, in your own words. */
  notIncluded?: string;
  /** Contract only: the rate the work was given at, e.g. Rs. 350 per Sq ft. */
  rate?: number;
  rateUnit?: string;
  /** Contract only: quantity the rate applies to (e.g. 2,000 Sq ft), if known. */
  rateQty?: number;
  /** Payments only. */
  method?: PaymentMethod;
  reference?: string;
}

export interface Expense {
  id: string;
  projectId: string;
  date: string;
  category: string;
  description: string;
  amount: number;
  method: PaymentMethod;
  paidTo?: string;
  receipt?: AttachmentInfo;
  /** Market purchases: what was bought (amount = total of items). */
  items?: BillItem[];
}

export interface Partner {
  id: string;
  name: string;
  phone?: string;
  sharePercent: number;
}

export interface Withdrawal {
  id: string;
  partnerId: string;
  projectId: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  note?: string;
}

export interface AppSettings {
  companyName: string;
  phone: string;
  address: string;
  adminName: string;
  adminEmail: string;
  /** Site expense categories. Missing = the built-in list. */
  expenseCategories?: string[];
  /** Units for material items. Missing = the built-in list. */
  units?: string[];
}

export interface DataState {
  projects: Project[];
  clientPayments: ClientPayment[];
  vendors: Party[];
  contractors: Party[];
  ledger: LedgerEntry[];
  expenses: Expense[];
  partners: Partner[];
  withdrawals: Withdrawal[];
  settings: AppSettings;
}

export type CollectionKey = Exclude<keyof DataState, "settings">;
