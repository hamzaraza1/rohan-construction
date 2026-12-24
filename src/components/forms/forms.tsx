"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Check, Plus, ShoppingCart, Truck, X } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useExpenseCategories, useStore, useUnits } from "@/lib/store";
import { checkAmount, checkDate, checkPhone, parseAmount, required, today, useForm, type Errors } from "@/lib/form";
import { advanceOf, balanceOf, contractOf, sum, VENDOR_STATUS_LABELS, vendorStatus } from "@/lib/calculations";
import { MARKET_PURCHASE } from "@/lib/mock-data";
import { formatMoney, PARTY_LABELS, PROJECT_STATUS_LABELS, UNITS, RATE_UNITS, defaultRateUnit, itemAmount, CONTRACT_RATE_UNITS } from "@/lib/format";
import type { AttachmentInfo, ClientPayment, EntryKind, Expense, LedgerEntry, Party, PartyType, Partner, PaymentMethod, Project, ProjectStatus, ProjectType, Withdrawal } from "@/lib/types";
import { Checkbox, FormField, Input, Segmented, Select, Textarea } from "@/components/ui/Field";
import { FileDrop } from "@/components/ui/FileDrop";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { FormModal, Grid, InfoBox, MethodField, ProjectSelect } from "./common";

const amountText = (n?: number) => (n === undefined ? "" : String(n));
const clean = <T extends Record<string, unknown>>(e: T) => Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as T;

// ------------------------------------------------------------------ project

function nextCode(projects: Project[]) {
  const yy = today().slice(2, 4);
  const max = Math.max(0, ...projects.filter((p) => p.code.startsWith(`RC-${yy}`)).map((p) => Number(p.code.slice(5)) || 0));
  return `RC-${yy}${String(max + 1).padStart(2, "0")}`;
}

type ProjectF = {
  name: string;
  code: string;
  clientName: string;
  clientPhone: string;
  location: string;
  contractAmount: string;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  notes: string;
  type: ProjectType;
  labourRate: string;
  coveredArea: string;
};

const numOr0 = (s: string) => (s.trim() && Number.isFinite(parseAmount(s)) ? parseAmount(s) : 0);
const checkQty = (s: string) => (/^\d+(\.\d{1,3})?$/.test(s.replace(/,/g, "").trim()) && parseAmount(s) > 0 ? undefined : "Enter a valid quantity");

export function ProjectForm({ project, onClose, onSaved }: { project?: Project; onClose: () => void; onSaved?: (id: string) => void }) {
  const { data, add, update } = useStore();
  const toast = useToast();
  const { values, set, bind, errors, handleSubmit } = useForm<ProjectF>(
    {
      name: project?.name ?? "",
      code: project?.code ?? nextCode(data.projects),
      clientName: project?.clientName ?? "",
      clientPhone: project?.clientPhone ?? "",
      location: project?.location ?? "",
      contractAmount: amountText(project?.contractAmount),
      startDate: project?.startDate ?? today(),
      endDate: project?.endDate ?? "",
      status: project?.status ?? "ACTIVE",
      notes: project?.notes ?? "",
      type: project?.type ?? "WITH_MATERIAL",
      labourRate: project?.labourRate ? String(project.labourRate) : "",
      coveredArea: project?.coveredArea ? String(project.coveredArea) : "",
    },
    (v) =>
      clean({
        name: required(v.name, "Project name"),
        code: required(v.code, "Code") ?? (data.projects.some((p) => p.code.toLowerCase() === v.code.trim().toLowerCase() && p.id !== project?.id) ? "This code is already used" : undefined),
        clientName: required(v.clientName, "Client name"),
        clientPhone: checkPhone(v.clientPhone),
        location: required(v.location, "Site location"),
        contractAmount: checkAmount(v.contractAmount),
        labourRate: v.type === "LABOUR_RATE" ? checkAmount(v.labourRate) : undefined,
        coveredArea: v.type === "LABOUR_RATE" && v.coveredArea.trim() ? checkQty(v.coveredArea) : undefined,
        startDate: checkDate(v.startDate, { notFuture: false }),
        endDate: v.endDate ? checkDate(v.endDate, { notFuture: false, min: v.startDate }) : v.status === "COMPLETED" ? "Completion date is required" : undefined,
      }) as Errors<ProjectF>,
  );

  const submit = handleSubmit((v) => {
    const row = {
      name: v.name.trim(),
      code: v.code.trim().toUpperCase(),
      clientName: v.clientName.trim(),
      clientPhone: v.clientPhone.trim(),
      location: v.location.trim(),
      contractAmount: parseAmount(v.contractAmount),
      startDate: v.startDate,
      endDate: v.endDate || undefined,
      status: v.status,
      notes: v.notes.trim() || undefined,
      type: v.type,
      labourRate: v.type === "LABOUR_RATE" ? numOr0(v.labourRate) || undefined : undefined,
      coveredArea: v.type === "LABOUR_RATE" ? numOr0(v.coveredArea) || undefined : undefined,
    };
    if (project) {
      update("projects", project.id, row);
      toast("Project updated");
      onClose();
    } else {
      const id = add("projects", row);
      toast("Project created");
      onClose();
      onSaved?.(id);
    }
  });

  // Labour rate × covered area fills the contract amount (it can still be changed by hand).
  const setLabour = (key: "labourRate" | "coveredArea", value: string) => {
    set(key, value);
    const r = key === "labourRate" ? numOr0(value) : numOr0(values.labourRate);
    const a = key === "coveredArea" ? numOr0(value) : numOr0(values.coveredArea);
    if (r > 0 && a > 0) set("contractAmount", String(Math.round(r * a)));
  };
  const labour = values.type === "LABOUR_RATE";

  return (
    <FormModal title={project ? "Edit project" : "New project"} description="Choose the contract type, then the site and client details." onClose={onClose} onSubmit={submit} size="lg" submitLabel={project ? "Save changes" : "Create project"}>
      <FormField label="Contract type">
        <Segmented
          name="projectType"
          value={values.type}
          onChange={(t) => set("type", t)}
          options={[
            { value: "WITH_MATERIAL" as const, label: "With Material" },
            { value: "LABOUR_RATE" as const, label: "Labour rate" },
          ]}
        />
      </FormField>
      <Grid>
        <FormField label="Project name" htmlFor="name" error={errors.name} required>
          <Input {...bind("name")} placeholder="e.g. DHA Phase 7 House" />
        </FormField>
        <FormField label="Project code" htmlFor="code" error={errors.code} required>
          <Input {...bind("code")} />
        </FormField>
        <FormField label="Client name" htmlFor="clientName" error={errors.clientName} required>
          <Input {...bind("clientName")} />
        </FormField>
        <FormField label="Client phone" htmlFor="clientPhone" error={errors.clientPhone} required>
          <Input {...bind("clientPhone")} placeholder="0300-1234567" inputMode="tel" />
        </FormField>
      </Grid>
      <FormField label="Site location" htmlFor="location" error={errors.location} required>
        <Input {...bind("location")} placeholder="Plot, block, area, city" />
      </FormField>
      {labour && (
        <Grid>
          <FormField label="Labour rate (Rs. per Sq ft)" htmlFor="labourRate" error={errors.labourRate} required>
            <Input {...bind("labourRate")} onChange={(e) => setLabour("labourRate", e.target.value)} inputMode="decimal" placeholder="e.g. 450" />
          </FormField>
          <FormField label="Covered area (Sq ft)" htmlFor="coveredArea" error={errors.coveredArea} hint="Rate × area fills the contract amount.">
            <Input {...bind("coveredArea")} onChange={(e) => setLabour("coveredArea", e.target.value)} inputMode="decimal" placeholder="e.g. 3000" />
          </FormField>
        </Grid>
      )}
      <Grid cols={3}>
        <FormField label="Contract amount (Rs.)" htmlFor="contractAmount" error={errors.contractAmount} required>
          <Input {...bind("contractAmount")} inputMode="decimal" placeholder="0" />
        </FormField>
        <FormField label="Start date" htmlFor="startDate" error={errors.startDate} required>
          <Input {...bind("startDate")} type="date" />
        </FormField>
        <FormField label="Status" htmlFor="status">
          <Select {...bind("status")}>
            {Object.entries(PROJECT_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </FormField>
      </Grid>
      {values.status === "COMPLETED" && (
        <FormField label="Completion date" htmlFor="endDate" error={errors.endDate} required>
          <Input {...bind("endDate")} type="date" />
        </FormField>
      )}
      <FormField label="Notes" htmlFor="notes">
        <Textarea {...bind("notes")} rows={2} placeholder="Covered area, floors, anything to remember" />
      </FormField>
      {labour ? (
        <InfoBox>Contract type: <b>Labour rate</b>. The client buys the material; the company pays labour and is paid the rate per Sq ft.</InfoBox>
      ) : (
        <InfoBox>Contract type: <b>With Material</b>. The company buys material and pays labour; the client pays the agreed contract amount.</InfoBox>
      )}
    </FormModal>
  );
}

// ----------------------------------------------------------- client payment

type PayF = { projectId: string; date: string; amount: string; method: PaymentMethod; reference: string; note: string };

export function ClientPaymentForm({ payment, projectId, onClose }: { payment?: ClientPayment; projectId?: string; onClose: () => void }) {
  const { add, update } = useStore();
  const toast = useToast();
  const { values, set, bind, errors, handleSubmit } = useForm<PayF>(
    { projectId: payment?.projectId ?? projectId ?? "", date: payment?.date ?? today(), amount: amountText(payment?.amount), method: payment?.method ?? "BANK_TRANSFER", reference: payment?.reference ?? "", note: payment?.note ?? "" },
    (v) => clean({ projectId: required(v.projectId, "Project"), date: checkDate(v.date), amount: checkAmount(v.amount) }) as Errors<PayF>,
  );
  const submit = handleSubmit((v) => {
    const row = { projectId: v.projectId, date: v.date, amount: parseAmount(v.amount), method: v.method, reference: v.reference.trim() || undefined, note: v.note.trim() || undefined };
    if (payment) update("clientPayments", payment.id, row);
    else add("clientPayments", row);
    toast(payment ? "Payment updated" : "Client payment recorded");
    onClose();
  });
  return (
    <FormModal title={payment ? "Edit client payment" : "Record client payment"} description="Money received from the client" onClose={onClose} onSubmit={submit}>
      <FormField label="Project" htmlFor="projectId" error={errors.projectId} required>
        <ProjectSelect {...bind("projectId")} />
      </FormField>
      <Grid>
        <FormField label="Date" htmlFor="date" error={errors.date} required>
          <Input {...bind("date")} type="date" />
        </FormField>
        <FormField label="Amount (Rs.)" htmlFor="amount" error={errors.amount} required>
          <Input {...bind("amount")} inputMode="decimal" placeholder="0" />
        </FormField>
      </Grid>
      <FormField label="Received by">
        <MethodField value={values.method} onChange={(m) => set("method", m)} />
      </FormField>
      <Grid>
        <FormField label={values.method === "CASH" ? "Receipt no." : values.method === "CHEQUE" ? "Cheque no." : "Transaction ID"} htmlFor="reference">
          <Input {...bind("reference")} />
        </FormField>
        <FormField label="Note" htmlFor="note">
          <Input {...bind("note")} placeholder="e.g. 3rd installment" />
        </FormField>
      </Grid>
    </FormModal>
  );
}

// ------------------------------------------------------ vendor / contractor

type PartyF = { name: string; phone: string; work: string; address: string; isActive: boolean };

export function PartyForm({ type, party, onClose, onSaved }: { type: PartyType; party?: Party; onClose: () => void; onSaved?: (id: string) => void }) {
  const { add, update } = useStore();
  const toast = useToast();
  const L = PARTY_LABELS[type];
  const key = type === "VENDOR" ? "vendors" : "contractors";
  const { values, set, bind, errors, handleSubmit } = useForm<PartyF>(
    { name: party?.name ?? "", phone: party?.phone ?? "", work: party?.work ?? "", address: party?.address ?? "", isActive: party?.isActive ?? true },
    (v) => clean({ name: required(v.name, "Name"), phone: v.phone.trim() ? checkPhone(v.phone) : undefined, work: required(v.work, L.workLabel) }) as Errors<PartyF>,
  );
  const submit = handleSubmit((v) => {
    const row = { name: v.name.trim(), phone: v.phone.trim(), work: v.work.trim(), address: v.address.trim() || undefined, isActive: v.isActive };
    if (party) {
      update(key, party.id, row);
      toast(`${L.one} updated`);
      onClose();
    } else {
      const id = add(key, row);
      toast(`${L.one} added`);
      onClose();
      onSaved?.(id);
    }
  });
  return (
    <FormModal title={party ? `Edit ${L.one.toLowerCase()}` : `Add ${L.one.toLowerCase()}`} onClose={onClose} onSubmit={submit}>
      <Grid>
        <FormField label="Name" htmlFor="name" error={errors.name} required>
          <Input {...bind("name")} placeholder={type === "VENDOR" ? "e.g. Ittefaq Steel Traders" : "e.g. Ustad Akram"} />
        </FormField>
        <FormField label="Phone" htmlFor="phone" error={errors.phone} hint="Optional">
          <Input {...bind("phone")} placeholder="0300-1234567" inputMode="tel" />
        </FormField>
      </Grid>
      <FormField label={L.workLabel} htmlFor="work" error={errors.work} required>
        <Input {...bind("work")} placeholder={type === "VENDOR" ? "e.g. Cement, steel, bricks" : "e.g. Grey structure, plumbing"} />
      </FormField>
      <FormField label="Address" htmlFor="address">
        <Input {...bind("address")} />
      </FormField>
      <Checkbox label="Active" description="Inactive names are hidden when adding new entries" checked={values.isActive} onChange={(e) => set("isActive", e.target.checked)} />
    </FormModal>
  );
}

// ------------------------------------------------------------ ledger entry

type EntryF = { partyId: string; projectId: string; kind: EntryKind; date: string; amount: string; description: string; billNo: string; status: "PAID" | "PARTLY" | "UNPAID" | "FROM_ADVANCE"; paidAmount: string; method: PaymentMethod; reference: string };
type ItemRow = { key: number; name: string; size: string; quantity: string; unit: string; rate: string; rateUnit: string };

let itemKey = 0;
const blankItem = (): ItemRow => ({ key: ++itemKey, name: "", size: "", quantity: "", unit: "Ton", rate: "", rateUnit: defaultRateUnit("Ton") });
const num = (s: string) => Number(String(s).replace(/,/g, "").trim());
const lineTotal = (r: ItemRow) => (num(r.quantity) > 0 && num(r.rate) > 0 ? Math.round(itemAmount({ quantity: num(r.quantity), unit: r.unit, rate: num(r.rate), rateUnit: r.rateUnit }) * 100) / 100 : 0);

function checkItem(r: ItemRow) {
  const e: Partial<Record<"name" | "quantity" | "rate", string>> = {};
  if (!r.name.trim()) e.name = "Item is required";
  const q = String(r.quantity).replace(/,/g, "").trim();
  if (!q) e.quantity = "Required";
  else if (!/^\d+(\.\d{1,3})?$/.test(q) || num(q) <= 0) e.quantity = "Invalid";
  const rt = String(r.rate).replace(/,/g, "").trim();
  if (!rt) e.rate = "Required";
  else if (!/^\d+(\.\d{1,2})?$/.test(rt) || num(rt) <= 0) e.rate = "Invalid";
  return e;
}

/** Material lines on a vendor bill. The bill total is worked out from these. */
function ItemsEditor({ rows, onChange, showErrors, suggestions }: { rows: ItemRow[]; onChange: (r: ItemRow[]) => void; showErrors: boolean; suggestions: string[] }) {
  const set = (key: number, patch: Partial<ItemRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const total = rows.reduce((t, r) => t + lineTotal(r), 0);
  const { data, updateSettings } = useStore();
  const toast = useToast();
  const units = useUnits();
  // Row whose unit box is in "type a new unit" mode.
  const [newUnit, setNewUnit] = useState<{ key: number; text: string } | null>(null);
  const addUnit = () => {
    if (!newUnit) return;
    const name = newUnit.text.trim().replace(/\s+/g, " ");
    if (!name) return setNewUnit(null);
    const existing = units.find((u) => u.toLowerCase() === name.toLowerCase());
    if (!existing) {
      updateSettings({ units: [...(data.settings.units ?? UNITS), name] });
      toast(`Unit "${name}" added`);
    }
    const unit = existing ?? name;
    set(newUnit.key, { unit, rateUnit: defaultRateUnit(unit) });
    setNewUnit(null);
  };
  return (
    <div className="space-y-3">
      <datalist id="item-names">{suggestions.map((n) => <option key={n} value={n} />)}</datalist>
      {rows.map((r, i) => {
        const e = showErrors ? checkItem(r) : {};
        return (
          <div key={r.key} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Item {i + 1}</span>
              {rows.length > 1 && (
                <button type="button" onClick={() => onChange(rows.filter((x) => x.key !== r.key))} className="text-xs font-medium text-red-600 hover:underline">Remove</button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Item" htmlFor={`item-name-${i}`} error={e.name} required>
                <Input id={`item-name-${i}`} list="item-names" value={r.name} invalid={Boolean(e.name)} onChange={(ev) => set(r.key, { name: ev.target.value })} placeholder="e.g. Steel, Cement, Bricks" />
              </FormField>
              <FormField label="Size / grade / brand" htmlFor={`item-size-${i}`}>
                <Input id={`item-size-${i}`} value={r.size} onChange={(ev) => set(r.key, { size: ev.target.value })} placeholder="e.g. 12mm, 60 grade, DG Khan" />
              </FormField>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <FormField label="Quantity" htmlFor={`item-qty-${i}`} error={e.quantity} required>
                <Input id={`item-qty-${i}`} inputMode="decimal" value={r.quantity} invalid={Boolean(e.quantity)} onChange={(ev) => set(r.key, { quantity: ev.target.value })} placeholder="0" />
              </FormField>
              <FormField label="Unit" htmlFor={`item-unit-${i}`}>
                {newUnit?.key === r.key ? (
                  <div className="flex gap-1">
                    <Input
                      id={`item-unit-${i}`}
                      autoFocus
                      aria-label="New unit"
                      value={newUnit.text}
                      onChange={(ev) => setNewUnit({ key: r.key, text: ev.target.value })}
                      onKeyDown={(ev) => {
                        if (ev.key === "Enter") { ev.preventDefault(); addUnit(); }
                        if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); setNewUnit(null); }
                      }}
                      placeholder="e.g. Feet"
                      style={{ flex: "1 1 0", minWidth: 0, width: "auto" }}
                    />
                    <Button size="sm" onClick={addUnit} aria-label="Add unit" className="h-10 px-2"><Check className="size-4" /></Button>
                    <Button size="sm" variant="secondary" onClick={() => setNewUnit(null)} aria-label="Cancel new unit" className="h-10 px-2"><X className="size-4" /></Button>
                  </div>
                ) : (
                  <Select
                    id={`item-unit-${i}`}
                    value={r.unit}
                    onChange={(ev) => (ev.target.value === "__new" ? setNewUnit({ key: r.key, text: "" }) : set(r.key, { unit: ev.target.value, rateUnit: defaultRateUnit(ev.target.value) }))}
                  >
                    {units.map((u) => <option key={u} value={u}>{u}</option>)}
                    <option value="__new">+ Add new unit…</option>
                  </Select>
                )}
              </FormField>
              <FormField label={`Rate per ${r.rateUnit}`} htmlFor={`item-rate-${i}`} error={e.rate} required>
                <div className="flex gap-1.5">
                  <Input id={`item-rate-${i}`} style={{ flex: "1 1 0", minWidth: 0, width: "auto" }} inputMode="decimal" value={r.rate} invalid={Boolean(e.rate)} onChange={(ev) => set(r.key, { rate: ev.target.value })} placeholder="Rs." />
                  {RATE_UNITS[r.unit] && (
                    <Select id={`item-rate-unit-${i}`} aria-label="Rate per" style={{ width: 76, flexShrink: 0, paddingLeft: 8, paddingRight: 22 }} value={r.rateUnit} onChange={(ev) => set(r.key, { rateUnit: ev.target.value })}>
                      {RATE_UNITS[r.unit].map((u) => <option key={u.unit} value={u.unit}>/{u.unit}</option>)}
                    </Select>
                  )}
                </div>
              </FormField>
              <div className="min-w-0">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Amount</span>
                <p className="tabular flex h-10 items-center text-sm font-semibold text-slate-900">{formatMoney(lineTotal(r))}</p>
              </div>
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" size="sm" onClick={() => onChange([...rows, blankItem()])}><Plus className="size-4" /> Add another item</Button>
        <p className="text-sm text-slate-600">Items total: <b className="tabular text-base text-slate-900">{formatMoney(total)}</b></p>
      </div>
    </div>
  );
}

/** Partly paid amount: required, more than 0 and less than the total. */
function checkPart(v: string, total: number) {
  const e = checkAmount(v);
  if (e) return e;
  const n = parseAmount(v);
  if (total > 0 && n >= total) return "Must be less than the total. Choose Paid if it is fully paid.";
  return undefined;
}

const isBlank = (r: ItemRow) => !r.name.trim() && !r.size.trim() && !String(r.quantity).trim() && !String(r.rate).trim();

/**
 * Vendor: one simple payment entry, with optional material details (no bills, no balance).
 * Contractor: a bill or a payment in that contractor's ledger for one site.
 */
export function LedgerEntryForm({ type, entry, partyId, projectId, kind, advance, onClose }: { type: PartyType; entry?: LedgerEntry; partyId?: string; projectId?: string; kind?: EntryKind; advance?: boolean; onClose: () => void }) {
  const { data, add, update } = useStore();
  const toast = useToast();
  const L = PARTY_LABELS[type];
  const isVendor = type === "VENDOR";
  const parties = isVendor ? data.vendors : data.contractors;
  const [isAdvance, setIsAdvance] = useState(isVendor && (entry ? Boolean(entry.advance) : Boolean(advance)));
  const [items, setItems] = useState<ItemRow[]>(() =>
    entry?.items?.length ? entry.items.map((it) => ({ key: ++itemKey, name: it.name, size: it.size ?? "", quantity: String(it.quantity), unit: it.unit, rate: String(it.rate), rateUnit: it.rateUnit ?? it.unit })) : [blankItem()],
  );
  const [tried, setTried] = useState(false);
  const filled = items.filter((r) => !isBlank(r));
  const hasItems = isVendor && !isAdvance && filled.length > 0;
  const itemsTotal = filled.reduce((t, r) => t + lineTotal(r), 0);
  // Advance left with this vendor on the chosen site (this entry left out, so editing works).
  const advanceLeftFor = (pid: string, site: string) =>
    isVendor && pid && site ? sum(data.ledger.filter((e) => e.partyType === "VENDOR" && e.partyId === pid && e.projectId === site && e.id !== entry?.id), advanceOf) : undefined;
  const { values, set, bind, errors, handleSubmit } = useForm<EntryF>(
    {
      partyId: entry?.partyId ?? partyId ?? "",
      projectId: entry?.projectId ?? projectId ?? "",
      kind: isVendor ? "PAYMENT" : (entry?.kind ?? kind ?? "BILL"),
      date: entry?.date ?? today(),
      amount: amountText(entry?.amount),
      description: entry?.description ?? "",
      billNo: entry?.billNo ?? "",
      status: entry && !entry.advance ? (vendorStatus(entry) as EntryF["status"]) : "PAID",
      paidAmount: entry?.paidAmount !== undefined && entry.paidAmount < entry.amount ? amountText(entry.paidAmount) : "",
      method: entry?.method ?? "CASH",
      reference: entry?.reference ?? "",
    },
    (v) =>
      clean({
        partyId: required(v.partyId, L.one),
        projectId: required(v.projectId, "Project"),
        date: checkDate(v.date),
        amount: hasItems ? undefined : checkAmount(v.amount),
        paidAmount: isVendor && !isAdvance && v.status === "PARTLY" ? checkPart(v.paidAmount, hasItems ? itemsTotal : parseAmount(v.amount)) : undefined,
        status: (() => {
          if (!isVendor || isAdvance || v.status !== "FROM_ADVANCE") return undefined;
          const left = advanceLeftFor(v.partyId, v.projectId) ?? 0;
          return (hasItems ? itemsTotal : parseAmount(v.amount) || 0) > left + 0.001 ? `Only ${formatMoney(Math.max(0, left))} advance left with this vendor on this site` : undefined;
        })(),
        description: !isVendor && v.kind === "BILL" ? required(v.description, "Description") : undefined,
      }) as Errors<EntryF>,
  );
  const suggestions = useMemo(() => [...new Set(data.ledger.flatMap((e) => e.items?.map((i) => i.name) ?? []))].sort(), [data.ledger]);
  const advanceLeftHere = advanceLeftFor(values.partyId, values.projectId);

  const current = !isVendor && values.partyId && values.projectId ? balanceOf(data.ledger.filter((e) => e.partyType === type && e.partyId === values.partyId && e.projectId === values.projectId && e.id !== entry?.id)) : undefined;

  const submit = (ev: FormEvent) => {
    setTried(true);
    const itemsOk = !hasItems || filled.every((r) => Object.keys(checkItem(r)).length === 0);
    handleSubmit((v) => {
      if (!itemsOk) {
        document.getElementById("item-name-0")?.scrollIntoView({ block: "center" });
        return;
      }
      const unpaid = isVendor && !isAdvance && v.status === "UNPAID";
      const partly = isVendor && !isAdvance && v.status === "PARTLY";
      const fromAdvance = isVendor && !isAdvance && v.status === "FROM_ADVANCE";
      const lineItems = hasItems ? filled.map((r) => ({ name: r.name.trim(), size: r.size.trim() || undefined, quantity: num(r.quantity), unit: r.unit, rate: num(r.rate), rateUnit: r.rateUnit !== r.unit ? r.rateUnit : undefined })) : undefined;
      const row = {
        partyType: type,
        partyId: v.partyId,
        projectId: v.projectId,
        kind: v.kind,
        date: v.date,
        amount: lineItems ? Math.round(lineItems.reduce((t, i) => t + itemAmount(i), 0) * 100) / 100 : parseAmount(v.amount),
        description: v.description.trim() || (isAdvance ? "Advance" : v.kind === "PAYMENT" && !lineItems ? "Payment" : ""),
        items: lineItems,
        billNo: isVendor && !isAdvance ? v.billNo.trim() || undefined : undefined,
        advance: isAdvance || undefined,
        fromAdvance: fromAdvance || undefined,
        unpaid: unpaid || undefined,
        paidAmount: partly ? parseAmount(v.paidAmount) : undefined,
        method: v.kind === "PAYMENT" && !unpaid && !fromAdvance ? v.method : undefined,
        reference: v.kind === "PAYMENT" && !unpaid && !fromAdvance ? v.reference.trim() || undefined : undefined,
      };
      if (entry) update("ledger", entry.id, row);
      else add("ledger", row);
      toast(isVendor ? (isAdvance ? `Advance ${entry ? "updated" : "added"}` : `Vendor entry ${entry ? "updated" : "added"} (${VENDOR_STATUS_LABELS[v.status].toLowerCase()})`) : `${v.kind === "BILL" ? L.billLabel : "Payment"} ${entry ? "updated" : "added"}`);
      onClose();
    })(ev);
  };

  return (
    <FormModal
      title={isVendor ? (isAdvance ? `${entry ? "Edit" : "Add"} advance payment` : `${entry ? "Edit" : "Add"} vendor entry`) : `${entry ? "Edit" : "Add"} contractor ledger entry`}
      description={isVendor ? (isAdvance ? "Money given to the vendor before the material comes" : "Material from the vendor, paid or unpaid") : "Each site has its own ledger"}
      onClose={onClose}
      onSubmit={submit}
      size={isVendor ? "lg" : "md"}
    >
      {isVendor && !entry && (
        <FormField label="Entry type">
          <Segmented
            name="vendorType"
            value={isAdvance ? "ADVANCE" : "MATERIAL"}
            onChange={(t) => setIsAdvance(t === "ADVANCE")}
            options={[
              { value: "MATERIAL" as const, label: "Material" },
              { value: "ADVANCE" as const, label: "Advance payment" },
            ]}
          />
        </FormField>
      )}
      {!isVendor && (
        <FormField label="Entry type">
          <Segmented
            name="kind"
            value={values.kind}
            onChange={(k) => set("kind", k)}
            options={[
              { value: "BILL" as const, label: `${L.billLabel} (we owe)` },
              { value: "PAYMENT" as const, label: "Payment (we paid)" },
            ]}
          />
        </FormField>
      )}
      <Grid>
        <FormField label={L.one} htmlFor="partyId" error={errors.partyId} required>
          <Select {...bind("partyId")}>
            <option value="">Select {L.one.toLowerCase()}…</option>
            {parties.filter((p) => p.isActive || p.id === values.partyId).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.work}</option>)}
          </Select>
        </FormField>
        <FormField label="Project (site)" htmlFor="projectId" error={errors.projectId} required>
          <ProjectSelect {...bind("projectId")} />
        </FormField>
      </Grid>
      {current && (
        <InfoBox tone={current.balance > 0 ? "amber" : "slate"}>
          Current balance on this site:{" "}
          <b>{current.balance > 0 ? `${formatMoney(current.balance)} payable` : current.balance < 0 ? `${formatMoney(-current.balance)} advance with them` : "settled (Rs. 0)"}</b>
        </InfoBox>
      )}
      {isVendor && advanceLeftHere !== undefined && (advanceLeftHere !== 0 || values.status === "FROM_ADVANCE") && (
        <InfoBox tone={advanceLeftHere > 0 ? "slate" : "amber"}>
          Advance with this vendor on this site: <b>{formatMoney(Math.max(0, advanceLeftHere))}</b>
          {advanceLeftHere < 0 && <> (material taken {formatMoney(-advanceLeftHere)} beyond the advance)</>}
        </InfoBox>
      )}
      {isVendor && isAdvance ? (
        <>
          <Grid>
            <FormField label="Date" htmlFor="date" error={errors.date} required>
              <Input {...bind("date")} type="date" />
            </FormField>
            <FormField label="Advance amount (Rs.)" htmlFor="amount" error={errors.amount} required>
              <Input {...bind("amount")} inputMode="decimal" placeholder="0" />
            </FormField>
          </Grid>
          <FormField label="Note" htmlFor="description" hint="Later, when material comes, choose status “Paid from advance” and it is taken from this advance.">
            <Input {...bind("description")} placeholder="Optional, e.g. advance for steel booking" />
          </FormField>
        </>
      ) : isVendor ? (
        <>
          <Grid>
            <FormField label="Date" htmlFor="date" error={errors.date} required>
              <Input {...bind("date")} type="date" />
            </FormField>
            <FormField label="Bill / challan no." htmlFor="billNo">
              <Input {...bind("billNo")} placeholder="Optional" />
            </FormField>
          </Grid>
          <FormField label="Material" hint="Fill the items and the amount is worked out for you. Or leave them empty and type the amount.">
            <ItemsEditor rows={items} onChange={setItems} showErrors={tried && hasItems} suggestions={suggestions} />
          </FormField>
          <Grid>
            <FormField
              label="Status"
              htmlFor="status"
              error={errors.status}
              hint={values.status === "UNPAID" ? "Not counted in expenses until you change it to Paid" : values.status === "PARTLY" ? "Pay more later by editing this entry" : values.status === "FROM_ADVANCE" ? "Taken from the advance already given. No new payment." : undefined}
            >
              <Select {...bind("status")}>
                <option value="PAID">Paid</option>
                <option value="PARTLY">Partly paid</option>
                <option value="UNPAID">Unpaid</option>
                <option value="FROM_ADVANCE">Paid from advance</option>
              </Select>
            </FormField>
            {hasItems ? (
              <FormField label="Amount">
                <p className="tabular flex h-10 items-center rounded-lg bg-brand-50 px-3 text-base font-semibold text-slate-900">{formatMoney(itemsTotal)}</p>
              </FormField>
            ) : (
              <FormField label="Amount (Rs.)" htmlFor="amount" error={errors.amount} required>
                <Input {...bind("amount")} inputMode="decimal" placeholder="0" />
              </FormField>
            )}
          </Grid>
          {values.status === "PARTLY" && (() => {
            const total = hasItems ? itemsTotal : parseAmount(values.amount) || 0;
            const paidNow = parseAmount(values.paidAmount) || 0;
            return (
              <Grid>
                <FormField label="Paid so far (Rs.)" htmlFor="paidAmount" error={errors.paidAmount} required>
                  <Input {...bind("paidAmount")} inputMode="decimal" placeholder="e.g. 200000" />
                </FormField>
                <FormField label="Still unpaid">
                  <p className="tabular flex h-10 items-center rounded-lg bg-amber-50 px-3 text-base font-semibold text-amber-800">{formatMoney(Math.max(0, total - paidNow))}</p>
                </FormField>
              </Grid>
            );
          })()}
          <FormField label="Note" htmlFor="description">
            <Input {...bind("description")} placeholder="Optional, e.g. advance, delivered at site" />
          </FormField>
        </>
      ) : (
        <>
          <Grid>
            <FormField label="Date" htmlFor="date" error={errors.date} required>
              <Input {...bind("date")} type="date" />
            </FormField>
            <FormField label="Amount (Rs.)" htmlFor="amount" error={errors.amount} required>
              <Input {...bind("amount")} inputMode="decimal" placeholder="0" />
            </FormField>
          </Grid>
          <FormField label="Description" htmlFor="description" error={errors.description} required={values.kind === "BILL"}>
            <Input {...bind("description")} placeholder={values.kind === "PAYMENT" ? "e.g. Advance, installment" : "e.g. Brick work ground floor"} />
          </FormField>
        </>
      )}
      {values.kind === "PAYMENT" && !(isVendor && !isAdvance && (values.status === "UNPAID" || values.status === "FROM_ADVANCE")) && (
        <>
          <FormField label="Paid by">
            <MethodField value={values.method} onChange={(m) => set("method", m)} />
          </FormField>
          <FormField label={values.method === "CASH" ? "Receipt no." : values.method === "CHEQUE" ? "Cheque no." : "Transaction ID"} htmlFor="reference">
            <Input {...bind("reference")} />
          </FormField>
        </>
      )}
    </FormModal>
  );
}

// ----------------------------------------------------------------- expense

type ExpF = { projectId: string; date: string; category: string; description: string; amount: string; method: PaymentMethod; paidTo: string };

export function ExpenseForm({ expense, projectId, category, onClose }: { expense?: Expense; projectId?: string; category?: string; onClose: () => void }) {
  const { data, add, update, updateSettings } = useStore();
  const toast = useToast();
  const categories = useExpenseCategories();
  const [newCat, setNewCat] = useState<string | null>(null);
  const [newCatError, setNewCatError] = useState<string>();
  const [receipt, setReceipt] = useState<AttachmentInfo | undefined>(expense?.receipt);
  const [items, setItems] = useState<ItemRow[]>(() =>
    expense?.items?.length ? expense.items.map((it) => ({ key: ++itemKey, name: it.name, size: it.size ?? "", quantity: String(it.quantity), unit: it.unit, rate: String(it.rate), rateUnit: it.rateUnit ?? it.unit })) : [{ ...blankItem(), unit: "Nos", rateUnit: "Nos" }],
  );
  const [tried, setTried] = useState(false);
  const filled = items.filter((r) => !isBlank(r));
  const suggestions = useMemo(() => [...new Set(data.expenses.flatMap((e) => e.items?.map((i) => i.name) ?? []))].sort(), [data.expenses]);
  const { values, set, bind, errors, handleSubmit } = useForm<ExpF>(
    { projectId: expense?.projectId ?? projectId ?? "", date: expense?.date ?? today(), category: expense?.category ?? category ?? "", description: expense?.description ?? "", amount: amountText(expense?.amount), method: expense?.method ?? "CASH", paidTo: expense?.paidTo ?? "" },
    (v) => {
      const market = v.category === MARKET_PURCHASE && items.some((r) => !isBlank(r));
      return clean({ projectId: required(v.projectId, "Project"), date: checkDate(v.date), category: required(v.category, "Category"), description: v.category === MARKET_PURCHASE ? undefined : required(v.description, "Description"), amount: market ? undefined : checkAmount(v.amount) }) as Errors<ExpF>;
    },
  );
  const isMarket = values.category === MARKET_PURCHASE;
  const addCategory = () => {
    const name = (newCat ?? "").trim().replace(/\s+/g, " ");
    if (!name) return setNewCatError("Type a name");
    const existing = categories.find((c) => c.toLowerCase() === name.toLowerCase());
    if (!existing) {
      updateSettings({ expenseCategories: [...(data.settings.expenseCategories ?? categories.filter((c) => c !== MARKET_PURCHASE)), name] });
      toast(`Category "${name}" added`);
    }
    set("category", existing ?? name);
    setNewCat(null);
    setNewCatError(undefined);
  };
  const hasItems = isMarket && filled.length > 0;
  const itemsTotal = filled.reduce((t, r) => t + lineTotal(r), 0);
  const submit = (ev: FormEvent) => {
    setTried(true);
    const itemsOk = !hasItems || filled.every((r) => Object.keys(checkItem(r)).length === 0);
    handleSubmit((v) => {
      if (!itemsOk) return;
      const lineItems = hasItems ? filled.map((r) => ({ name: r.name.trim(), size: r.size.trim() || undefined, quantity: num(r.quantity), unit: r.unit, rate: num(r.rate), rateUnit: r.rateUnit !== r.unit ? r.rateUnit : undefined })) : undefined;
      const amount = lineItems ? Math.round(lineItems.reduce((t, i) => t + itemAmount(i), 0) * 100) / 100 : parseAmount(v.amount);
      const row = { projectId: v.projectId, date: v.date, category: v.category, description: v.description.trim(), amount, items: lineItems, method: v.method, paidTo: v.paidTo.trim() || undefined, receipt };
      if (expense) update("expenses", expense.id, row);
      else add("expenses", row);
      toast(isMarket ? (expense ? "Market purchase updated" : "Market purchase added") : expense ? "Expense updated" : "Expense added");
      onClose();
    })(ev);
  };
  return (
    <FormModal
      title={isMarket ? (expense ? "Edit market purchase" : "Add market purchase") : expense ? "Edit site expense" : "Add site expense"}
      description={isMarket ? "Things bought straight from the market for this site, e.g. membrane sheet, charpai, water cooler" : "Small site costs that are not part of a vendor or contractor ledger"}
      onClose={onClose}
      onSubmit={submit}
      size={isMarket ? "lg" : "md"}
    >
      <Grid>
        <FormField label="Project" htmlFor="projectId" error={errors.projectId} required>
          <ProjectSelect {...bind("projectId")} />
        </FormField>
        <FormField label="Category" htmlFor="category" error={newCat === null ? errors.category : newCatError} required>
          {newCat === null ? (
            <Select
              {...bind("category")}
              onChange={(e) => {
                if (e.target.value === "__new") setNewCat("");
                else set("category", e.target.value);
              }}
            >
              <option value="">Select category…</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              <option value="__new">+ Add new category…</option>
            </Select>
          ) : (
            <div className="flex gap-1.5">
              <Input
                id="new-category"
                autoFocus
                value={newCat}
                invalid={Boolean(newCatError)}
                onChange={(e) => { setNewCat(e.target.value); setNewCatError(undefined); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCategory(); } }}
                placeholder="New category name"
                style={{ flex: "1 1 0", minWidth: 0, width: "auto" }}
              />
              <Button size="sm" onClick={addCategory} className="h-10">Add</Button>
              <Button size="sm" variant="secondary" onClick={() => { setNewCat(null); setNewCatError(undefined); }} className="h-10">Cancel</Button>
            </div>
          )}
        </FormField>
      </Grid>
      {isMarket ? (
        <>
          <FormField label="What was bought" hint="Fill the items and the amount is worked out for you. Or leave them empty and type the amount.">
            <ItemsEditor rows={items} onChange={setItems} showErrors={tried && hasItems} suggestions={suggestions} />
          </FormField>
          <Grid>
            <FormField label="Date" htmlFor="date" error={errors.date} required>
              <Input {...bind("date")} type="date" />
            </FormField>
            {hasItems ? (
              <FormField label="Amount">
                <p className="tabular flex h-10 items-center rounded-lg bg-brand-50 px-3 text-base font-semibold text-slate-900">{formatMoney(itemsTotal)}</p>
              </FormField>
            ) : (
              <FormField label="Amount (Rs.)" htmlFor="amount" error={errors.amount} required>
                <Input {...bind("amount")} inputMode="decimal" placeholder="0" />
              </FormField>
            )}
          </Grid>
          <FormField label="Note" htmlFor="description">
            <Input {...bind("description")} placeholder="Optional" />
          </FormField>
        </>
      ) : (
        <>
          <FormField label="Description" htmlFor="description" error={errors.description} required>
            <Input {...bind("description")} placeholder="e.g. Generator diesel" />
          </FormField>
          <Grid>
            <FormField label="Date" htmlFor="date" error={errors.date} required>
              <Input {...bind("date")} type="date" />
            </FormField>
            <FormField label="Amount (Rs.)" htmlFor="amount" error={errors.amount} required>
              <Input {...bind("amount")} inputMode="decimal" placeholder="0" />
            </FormField>
          </Grid>
        </>
      )}
      <Grid>
        <FormField label="Paid by">
          <MethodField value={values.method} onChange={(m) => set("method", m)} allowCheque={false} />
        </FormField>
        <FormField label={isMarket ? "Shop / market" : "Paid to"} htmlFor="paidTo">
          <Input {...bind("paidTo")} placeholder={isMarket ? "Optional, e.g. Shah Alam Market" : "Optional"} />
        </FormField>
      </Grid>
      <FormField label="Receipt">
        <FileDrop value={receipt} onChange={setReceipt} />
      </FormField>
    </FormModal>
  );
}

// ---------------------------------------------------------------- material

/**
 * "Add material": first asks where it came from, then opens the vendor entry
 * form or the market purchase form with the site already chosen.
 */
export function AddMaterialForm({ projectId, onClose }: { projectId?: string; onClose: () => void }) {
  const [from, setFrom] = useState<"VENDOR" | "MARKET" | null>(null);
  if (from === "VENDOR") return <LedgerEntryForm type="VENDOR" projectId={projectId} onClose={onClose} />;
  if (from === "MARKET") return <ExpenseForm projectId={projectId} category={MARKET_PURCHASE} onClose={onClose} />;
  const choice = "flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-brand-500 hover:bg-brand-50 focus:ring-2 focus:ring-brand-500/30 focus:outline-none";
  return (
    <Modal open onClose={onClose} title="Add material" description="Where did this material come from?" size="sm">
      <div className="space-y-3">
        <button type="button" className={choice} onClick={() => setFrom("VENDOR")}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><Truck className="size-5" /></span>
          <span>
            <span className="block font-semibold text-slate-900">From a vendor</span>
            <span className="block text-sm text-slate-500">Steel, cement, bricks from your regular suppliers. Paid, partly paid or unpaid.</span>
          </span>
        </button>
        <button type="button" className={choice} onClick={() => setFrom("MARKET")}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-50 text-accent-600"><ShoppingCart className="size-5" /></span>
          <span>
            <span className="block font-semibold text-slate-900">Bought from the market</span>
            <span className="block text-sm text-slate-500">Membrane sheet, charpai, water cooler, layout accessories. Paid on the spot.</span>
          </span>
        </button>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- contract

type ContractF = { partyId: string; projectId: string; date: string; amount: string; description: string; notIncluded: string; rate: string; rateUnit: string; rateQty: string };

/** The agreed contract for one contractor on one site: amount and what is NOT included. */
export function ContractForm({ partyId, projectId, onClose }: { partyId?: string; projectId?: string; onClose: () => void }) {
  const { data, add, update } = useStore();
  const toast = useToast();
  const existingFor = (pid: string, site: string) => (pid && site ? contractOf(data.ledger, pid, site) : undefined);
  const start = existingFor(partyId ?? "", projectId ?? "");
  const { values, set, bind, errors, handleSubmit } = useForm<ContractF>(
    {
      partyId: partyId ?? "",
      projectId: projectId ?? "",
      date: start?.date ?? today(),
      amount: amountText(start?.amount),
      description: start?.description ?? "",
      notIncluded: start?.notIncluded ?? "",
      rate: start?.rate ? String(start.rate) : "",
      rateUnit: start?.rateUnit ?? "Sq ft",
      rateQty: start?.rateQty ? String(start.rateQty) : "",
    },
    (v) =>
      clean({
        partyId: required(v.partyId, "Contractor"),
        projectId: required(v.projectId, "Project"),
        date: checkDate(v.date),
        amount: checkAmount(v.amount),
        rate: v.rate.trim() ? checkAmount(v.rate) : undefined,
        rateQty: v.rateQty.trim() ? checkQty(v.rateQty) : undefined,
      }) as Errors<ContractF>,
  );
  const num = (s: string) => (s.trim() && Number.isFinite(parseAmount(s)) ? parseAmount(s) : 0);
  // Rate × quantity fills the contract amount (it can still be changed by hand).
  const setRatePart = (key: "rate" | "rateQty", value: string) => {
    set(key, value);
    const r = key === "rate" ? num(value) : num(values.rate);
    const q = key === "rateQty" ? num(value) : num(values.rateQty);
    if (r > 0 && q > 0) set("amount", String(Math.round(r * q)));
  };
  const existing = existingFor(values.partyId, values.projectId);
  const submit = handleSubmit((v) => {
    const row = {
      partyType: "CONTRACTOR" as const,
      partyId: v.partyId,
      projectId: v.projectId,
      kind: "BILL" as const,
      contract: true,
      date: v.date,
      amount: parseAmount(v.amount),
      description: v.description.trim() || "Contract",
      notIncluded: v.notIncluded.trim() || undefined,
      rate: num(v.rate) || undefined,
      rateUnit: num(v.rate) ? v.rateUnit : undefined,
      rateQty: num(v.rate) && num(v.rateQty) ? num(v.rateQty) : undefined,
    };
    const cur = existingFor(v.partyId, v.projectId);
    if (cur) update("ledger", cur.id, row);
    else add("ledger", row);
    toast(cur ? "Contract updated" : "Contract added");
    onClose();
  });
  return (
    <FormModal title={existing ? "Edit contract" : "Add contract"} description="The total amount agreed with this contractor for one site" onClose={onClose} onSubmit={submit}>
      <Grid>
        <FormField label="Contractor" htmlFor="partyId" error={errors.partyId} required>
          <Select {...bind("partyId")}>
            <option value="">Select contractor…</option>
            {data.contractors.filter((p) => p.isActive || p.id === values.partyId).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.work}</option>)}
          </Select>
        </FormField>
        <FormField label="Project (site)" htmlFor="projectId" error={errors.projectId} required>
          <ProjectSelect {...bind("projectId")} />
        </FormField>
      </Grid>
      {existing && !start && <InfoBox tone="amber">This contractor already has a contract on this site. Saving will update it.</InfoBox>}
      <Grid>
        <FormField label="Rate (Rs.)" htmlFor="rate" error={errors.rate} hint="The rate the work was given at.">
          <div className="flex gap-2">
            <Input {...bind("rate")} onChange={(e) => setRatePart("rate", e.target.value)} inputMode="decimal" placeholder="e.g. 350" />
            <Select id="rateUnit" aria-label="Rate per" value={values.rateUnit} onChange={(e) => set("rateUnit", e.target.value)} style={{ width: "9rem", flex: "none" }}>
              {CONTRACT_RATE_UNITS.map((u) => <option key={u} value={u}>per {u}</option>)}
            </Select>
          </div>
        </FormField>
        <FormField label={`Total ${values.rateUnit} (optional)`} htmlFor="rateQty" error={errors.rateQty} hint="Rate × this fills the contract amount.">
          <Input {...bind("rateQty")} onChange={(e) => setRatePart("rateQty", e.target.value)} inputMode="decimal" placeholder="e.g. 2000" />
        </FormField>
      </Grid>
      <Grid>
        <FormField label="Contract amount (Rs.)" htmlFor="amount" error={errors.amount} required>
          <Input {...bind("amount")} inputMode="decimal" placeholder="e.g. 2500000" />
        </FormField>
        <FormField label="Date" htmlFor="date" error={errors.date} required>
          <Input {...bind("date")} type="date" />
        </FormField>
      </Grid>
      <FormField label="Work in the contract" htmlFor="description">
        <Input {...bind("description")} placeholder="Optional, e.g. Sublet: grey structure and finishing" />
      </FormField>
      <FormField label="Not included in this contract" htmlFor="notIncluded" hint="Type anything that is not part of this contract.">
        <Textarea {...bind("notIncluded")} rows={3} placeholder="e.g. Colour / paint, steel work (grills, doors)" />
      </FormField>
    </FormModal>
  );
}

// -------------------------------------------------------------- withdrawal

type WdF = { partnerId: string; projectId: string; date: string; amount: string; method: PaymentMethod; note: string };

export function WithdrawalForm({ withdrawal, partnerId, projectId, onClose }: { withdrawal?: Withdrawal; partnerId?: string; projectId?: string; onClose: () => void }) {
  const { data, add, update } = useStore();
  const toast = useToast();
  const { values, set, bind, errors, handleSubmit } = useForm<WdF>(
    { partnerId: withdrawal?.partnerId ?? partnerId ?? "", projectId: withdrawal?.projectId ?? projectId ?? "", date: withdrawal?.date ?? today(), amount: amountText(withdrawal?.amount), method: withdrawal?.method ?? "CASH", note: withdrawal?.note ?? "" },
    (v) => clean({ partnerId: required(v.partnerId, "Partner"), projectId: required(v.projectId, "Project"), date: checkDate(v.date), amount: checkAmount(v.amount) }) as Errors<WdF>,
  );
  const submit = handleSubmit((v) => {
    const row = { partnerId: v.partnerId, projectId: v.projectId, date: v.date, amount: parseAmount(v.amount), method: v.method, note: v.note.trim() || undefined };
    if (withdrawal) update("withdrawals", withdrawal.id, row);
    else add("withdrawals", row);
    toast(withdrawal ? "Withdrawal updated" : "Withdrawal recorded");
    onClose();
  });
  return (
    <FormModal title={withdrawal ? "Edit withdrawal" : "Record partner withdrawal"} description="Taken out of this project: counted in its total expenses." onClose={onClose} onSubmit={submit}>
      <Grid>
        <FormField label="Partner" htmlFor="partnerId" error={errors.partnerId} required>
          <Select {...bind("partnerId")}>
            <option value="">Select partner…</option>
            {data.partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </FormField>
        <FormField label="From project" htmlFor="projectId" error={errors.projectId} required>
          <ProjectSelect {...bind("projectId")} />
        </FormField>
        <FormField label="Date" htmlFor="date" error={errors.date} required>
          <Input {...bind("date")} type="date" />
        </FormField>
        <FormField label="Amount (Rs.)" htmlFor="amount" error={errors.amount} required>
          <Input {...bind("amount")} inputMode="decimal" placeholder="0" />
        </FormField>
      </Grid>
      <FormField label="Taken as">
        <MethodField value={values.method} onChange={(m) => set("method", m)} allowCheque={false} />
      </FormField>
      <FormField label="Note" htmlFor="note">
        <Input {...bind("note")} placeholder="Optional" />
      </FormField>
    </FormModal>
  );
}

// ----------------------------------------------------------------- partner

type PartnerF = { name: string; phone: string; sharePercent: string };

export function PartnerForm({ partner, onClose }: { partner?: Partner; onClose: () => void }) {
  const { data, add, update } = useStore();
  const toast = useToast();
  const others = data.partners.filter((p) => p.id !== partner?.id).reduce((s, p) => s + p.sharePercent, 0);
  const { bind, errors, handleSubmit } = useForm<PartnerF>(
    { name: partner?.name ?? "", phone: partner?.phone ?? "", sharePercent: partner ? String(partner.sharePercent) : "" },
    (v) => {
      const n = Number(v.sharePercent);
      return clean({
        name: required(v.name, "Name"),
        phone: v.phone.trim() ? checkPhone(v.phone) : undefined,
        sharePercent: !v.sharePercent.trim() ? "Share is required" : !(n > 0 && n <= 100) ? "Enter a share between 1 and 100" : n + others > 100 ? `Shares would total ${n + others}%. Maximum is 100%.` : undefined,
      }) as Errors<PartnerF>;
    },
  );
  const submit = handleSubmit((v) => {
    const row = { name: v.name.trim(), phone: v.phone.trim() || undefined, sharePercent: Number(v.sharePercent) };
    if (partner) update("partners", partner.id, row);
    else add("partners", row);
    toast(partner ? "Partner updated" : "Partner added");
    onClose();
  });
  return (
    <FormModal title={partner ? "Edit partner" : "Add partner"} onClose={onClose} onSubmit={submit} size="sm">
      <FormField label="Name" htmlFor="name" error={errors.name} required>
        <Input {...bind("name")} />
      </FormField>
      <FormField label="Phone" htmlFor="phone" error={errors.phone}>
        <Input {...bind("phone")} inputMode="tel" />
      </FormField>
      <FormField label="Share (%)" htmlFor="sharePercent" error={errors.sharePercent} hint={`Other partners hold ${others}%`} required>
        <Input {...bind("sharePercent")} inputMode="decimal" />
      </FormField>
    </FormModal>
  );
}

