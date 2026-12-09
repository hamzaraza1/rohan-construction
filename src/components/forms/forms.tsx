"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { checkAmount, checkDate, checkPhone, parseAmount, required, today, useForm, type Errors } from "@/lib/form";
import { balanceOf } from "@/lib/calculations";
import { EXPENSE_CATEGORIES } from "@/lib/mock-data";
import { formatMoney, PARTY_LABELS, PROJECT_STATUS_LABELS } from "@/lib/format";
import type { AttachmentInfo, ClientPayment, EntryKind, Expense, LedgerEntry, Party, PartyType, Partner, PaymentMethod, Project, ProjectStatus, Withdrawal } from "@/lib/types";
import { Checkbox, FormField, Input, Segmented, Select, Textarea } from "@/components/ui/Field";
import { FileDrop } from "@/components/ui/FileDrop";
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

type ProjectF = { name: string; code: string; clientName: string; clientPhone: string; location: string; contractAmount: string; startDate: string; endDate: string; status: ProjectStatus; notes: string };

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
    },
    (v) =>
      clean({
        name: required(v.name, "Project name"),
        code: required(v.code, "Code") ?? (data.projects.some((p) => p.code.toLowerCase() === v.code.trim().toLowerCase() && p.id !== project?.id) ? "This code is already used" : undefined),
        clientName: required(v.clientName, "Client name"),
        clientPhone: checkPhone(v.clientPhone),
        location: required(v.location, "Site location"),
        contractAmount: checkAmount(v.contractAmount),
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

  return (
    <FormModal title={project ? "Edit project" : "New project"} description="All projects are With Material contracts." onClose={onClose} onSubmit={submit} size="lg" submitLabel={project ? "Save changes" : "Create project"}>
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
      <InfoBox>Contract type: <b>With Material</b>. The company buys material and pays labour; the client pays the agreed contract amount.</InfoBox>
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
    (v) => clean({ name: required(v.name, "Name"), phone: checkPhone(v.phone), work: required(v.work, L.workLabel) }) as Errors<PartyF>,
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
        <FormField label="Phone" htmlFor="phone" error={errors.phone} required>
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

type EntryF = { partyId: string; projectId: string; kind: EntryKind; date: string; amount: string; description: string; method: PaymentMethod; reference: string };

/** A bill or a payment in a vendor's / contractor's ledger for one site. */
export function LedgerEntryForm({ type, entry, partyId, projectId, kind, onClose }: { type: PartyType; entry?: LedgerEntry; partyId?: string; projectId?: string; kind?: EntryKind; onClose: () => void }) {
  const { data, add, update } = useStore();
  const toast = useToast();
  const L = PARTY_LABELS[type];
  const parties = type === "VENDOR" ? data.vendors : data.contractors;
  const { values, set, bind, errors, handleSubmit } = useForm<EntryF>(
    {
      partyId: entry?.partyId ?? partyId ?? "",
      projectId: entry?.projectId ?? projectId ?? "",
      kind: entry?.kind ?? kind ?? "BILL",
      date: entry?.date ?? today(),
      amount: amountText(entry?.amount),
      description: entry?.description ?? "",
      method: entry?.method ?? "CASH",
      reference: entry?.reference ?? "",
    },
    (v) => clean({ partyId: required(v.partyId, L.one), projectId: required(v.projectId, "Project"), date: checkDate(v.date), amount: checkAmount(v.amount), description: v.kind === "BILL" ? required(v.description, "Description") : undefined }) as Errors<EntryF>,
  );

  const current = values.partyId && values.projectId ? balanceOf(data.ledger.filter((e) => e.partyType === type && e.partyId === values.partyId && e.projectId === values.projectId && e.id !== entry?.id)) : undefined;

  const submit = handleSubmit((v) => {
    const row = {
      partyType: type,
      partyId: v.partyId,
      projectId: v.projectId,
      kind: v.kind,
      date: v.date,
      amount: parseAmount(v.amount),
      description: v.description.trim() || (v.kind === "PAYMENT" ? "Payment" : ""),
      method: v.kind === "PAYMENT" ? v.method : undefined,
      reference: v.kind === "PAYMENT" ? v.reference.trim() || undefined : undefined,
    };
    if (entry) update("ledger", entry.id, row);
    else add("ledger", row);
    toast(`${v.kind === "BILL" ? L.billLabel : "Payment"} ${entry ? "updated" : "added"}`);
    onClose();
  });

  return (
    <FormModal title={`${entry ? "Edit" : "Add"} ${L.one.toLowerCase()} ledger entry`} description="Each site has its own ledger" onClose={onClose} onSubmit={submit}>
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
      <Grid>
        <FormField label="Date" htmlFor="date" error={errors.date} required>
          <Input {...bind("date")} type="date" />
        </FormField>
        <FormField label="Amount (Rs.)" htmlFor="amount" error={errors.amount} required>
          <Input {...bind("amount")} inputMode="decimal" placeholder="0" />
        </FormField>
      </Grid>
      <FormField label="Description" htmlFor="description" error={errors.description} required={values.kind === "BILL"}>
        <Input {...bind("description")} placeholder={values.kind === "PAYMENT" ? "e.g. Advance, installment" : type === "VENDOR" ? "e.g. Cement 200 bags" : "e.g. Brick work ground floor"} />
      </FormField>
      {values.kind === "PAYMENT" && (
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

export function ExpenseForm({ expense, projectId, onClose }: { expense?: Expense; projectId?: string; onClose: () => void }) {
  const { add, update } = useStore();
  const toast = useToast();
  const [receipt, setReceipt] = useState<AttachmentInfo | undefined>(expense?.receipt);
  const { values, set, bind, errors, handleSubmit } = useForm<ExpF>(
    { projectId: expense?.projectId ?? projectId ?? "", date: expense?.date ?? today(), category: expense?.category ?? "", description: expense?.description ?? "", amount: amountText(expense?.amount), method: expense?.method ?? "CASH", paidTo: expense?.paidTo ?? "" },
    (v) => clean({ projectId: required(v.projectId, "Project"), date: checkDate(v.date), category: required(v.category, "Category"), description: required(v.description, "Description"), amount: checkAmount(v.amount) }) as Errors<ExpF>,
  );
  const submit = handleSubmit((v) => {
    const row = { projectId: v.projectId, date: v.date, category: v.category, description: v.description.trim(), amount: parseAmount(v.amount), method: v.method, paidTo: v.paidTo.trim() || undefined, receipt };
    if (expense) update("expenses", expense.id, row);
    else add("expenses", row);
    toast(expense ? "Expense updated" : "Expense added");
    onClose();
  });
  return (
    <FormModal title={expense ? "Edit site expense" : "Add site expense"} description="Small site costs that are not part of a vendor or contractor ledger" onClose={onClose} onSubmit={submit}>
      <Grid>
        <FormField label="Project" htmlFor="projectId" error={errors.projectId} required>
          <ProjectSelect {...bind("projectId")} />
        </FormField>
        <FormField label="Category" htmlFor="category" error={errors.category} required>
          <Select {...bind("category")}>
            <option value="">Select category…</option>
            {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </FormField>
      </Grid>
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
      <Grid>
        <FormField label="Paid by">
          <MethodField value={values.method} onChange={(m) => set("method", m)} allowCheque={false} />
        </FormField>
        <FormField label="Paid to" htmlFor="paidTo">
          <Input {...bind("paidTo")} placeholder="Optional" />
        </FormField>
      </Grid>
      <FormField label="Receipt">
        <FileDrop value={receipt} onChange={setReceipt} />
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
    <FormModal title={withdrawal ? "Edit withdrawal" : "Record partner withdrawal"} description="Reduces the project's cash. Not counted as an expense." onClose={onClose} onSubmit={submit}>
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

