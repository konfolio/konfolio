import {
  DEFAULT_GROUPS,
  makeField,
  missingCommonQuestions,
  restoreMissingParents,
  type CommonQuestionId,
  type Field,
} from "@/lib/formFieldPresets";

/* ---------- Types ---------- */
export type FeePayer = "organizer" | "applicant";

export type InvoiceItem = {
  id: string;
  name: string;
  description: string;
  price_cents: number | null;
  stock_limit: number | null;
  image_url: string | null;
  show_image: boolean;
  /** Applicant ids this item is limited to; empty = everyone */
  assigned_to: string[];
};

export type ItemListKey = "items" | "add_ons";

export type Invoice = {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  event_address: string | null;
  tags: string[] | null;
  description: string | null;
  cover_image_url: string | null;
  show_cover: boolean | null;
  form_id: string | null;
  form_title: string | null;
  tab: string | null;
  allow_unlisted: boolean | null;
  fields: Field[] | null;
  items: InvoiceItem[] | null;
  add_ons: InvoiceItem[] | null;
  processor_fee_payer: FeePayer | null;
  service_fee_payer: FeePayer | null;
  allow_note: boolean | null;
};

/** Everything the editor's undo/redo tracks: page 1 questions + the cart */
export type InvoiceEditorState = Pick<
  Invoice,
  "fields" | "items" | "add_ons" | "processor_fee_payer" | "service_fee_payer" | "allow_note"
>;

export const editorSnapshot = (inv: Invoice): InvoiceEditorState => ({
  fields: inv.fields,
  items: inv.items,
  add_ons: inv.add_ons,
  processor_fee_payer: inv.processor_fee_payer,
  service_fee_payer: inv.service_fee_payer,
  allow_note: inv.allow_note,
});

/* ---------- Questions (page 1) ---------- */
/** Payment tracking matches applicants on these, so they can't be deleted */
export const INVOICE_PROTECTED_FIELD_KEYS = ["first_name", "last_name", "business_name", "email"];

export const PROTECTED_INVOICE_MESSAGE =
  "First Name, Last Name, Business Name and Email are needed for payment tracking.";

export const isProtectedInvoiceField = (f: Pick<Field, "field_key">) =>
  INVOICE_PROTECTED_FIELD_KEYS.includes(f.field_key);

/** The identity questions share one block, with the payment-tracking line under it */
export const INVOICE_IDENTITY_GROUP = "invoice_identity";

export const inIdentityGroup = (f: Pick<Field, "group">) => f.group === INVOICE_IDENTITY_GROUP;

/** Same keys as createDefaultFields(), so they match the linked form */
const IDENTITY_QUESTIONS = [
  { key: "first_name", label: "First Name" },
  { key: "last_name", label: "Last Name" },
  { key: "business_name", label: "Business Name" },
  { key: "email", label: "Email" },
];

/* ---------- Defaults for a new invoice ---------- */
export function createDefaultInvoiceFields(): Field[] {
  return IDENTITY_QUESTIONS.map((q, i) =>
    makeField("short_text", 1, {
      label: q.label,
      field_key: q.key,
      group: INVOICE_IDENTITY_GROUP,
      required: true,
      sortOrder: i,
    }),
  );
}

/** Stable sort by page, so each page's questions stay together and in order */
export const sortByPage = <T extends Pick<Field, "page">>(list: T[]) =>
  [...list].sort((a, b) => (a.page ?? 1) - (b.page ?? 1));

/**
 * Prepares saved questions for the editor: pages numbered 1..N, default groups, missing "If …" parents,
 * and the identity questions together in one block at the top of page 1 (missing ones put back).
 */
export function withInvoiceBackfills(raw: Field[] | null | undefined): Field[] {
  if (!Array.isArray(raw) || raw.length === 0) return createDefaultInvoiceFields();

  const list = restoreMissingParents(
    raw.map((f) => {
      const next: Field = { ...f, page: Math.max(1, f.page ?? 1) };
      // Identity questions always show, share the identity block, and live on page 1
      if (isProtectedInvoiceField(next)) {
        return { ...next, page: 1, group: INVOICE_IDENTITY_GROUP, conditional: undefined };
      }
      // Only identity questions live in that group
      if (inIdentityGroup(next)) return { ...next, group: undefined };
      return !next.group && next.field_key && DEFAULT_GROUPS[next.field_key]
        ? { ...next, group: DEFAULT_GROUPS[next.field_key] }
        : next;
    }),
  );

  // Close gaps in page numbers (1, 3 → 1, 2); page 1 always exists
  const pages = Array.from(new Set([1, ...list.map((f) => f.page ?? 1)])).sort((a, b) => a - b);
  const renumber = new Map(pages.map((p, i) => [p, i + 1]));
  const paged = list.map((f) => {
    const page = renumber.get(f.page ?? 1) ?? 1;
    return page === f.page ? f : { ...f, page };
  });

  // Identity block first (saved order kept, missing ones added), then everything else by page
  const identity = paged.filter(isProtectedInvoiceField);
  const have = new Set(identity.map((f) => f.field_key));
  const missing = createDefaultInvoiceFields().filter((f) => !have.has(f.field_key));
  const rest = sortByPage(paged.filter((f) => !isProtectedInvoiceField(f)));

  return [...identity, ...missing, ...rest].map((f, i) => (f.sortOrder === i ? f : { ...f, sortOrder: i }));
}

/* ---------- Common Questions ---------- */
/** Premade questions offered on invoices (the rest are vendor-application specific) */
export const INVOICE_COMMON_QUESTION_IDS: CommonQuestionId[] = ["terms"];

/** Invoice premade questions not on the invoice yet */
export const missingInvoiceCommonQuestions = (fields: Pick<Field, "field_key">[]) =>
  missingCommonQuestions(fields).filter((q) => INVOICE_COMMON_QUESTION_IDS.includes(q.id));

/* ---------- Payment tracking ---------- */
export const DEFAULT_TRACKING_TAB = "All Submissions";

/* ---------- Cart ---------- */
export const newInvoiceItem = (): InvoiceItem => ({
  id: crypto.randomUUID(),
  name: "",
  description: "",
  price_cents: null,
  stock_limit: null,
  image_url: null,
  show_image: true,
  assigned_to: [],
});

/** 1250 → "12.50"; null → "" */
export const formatPrice = (cents: number | null) => (cents == null ? "" : (cents / 100).toFixed(2));

/** "12.5" → 1250; blank or invalid → null */
export const parsePrice = (text: string) => {
  if (!text.trim()) return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

/* ---------- Fees ---------- */
export const FEE_PAYERS: { value: FeePayer; label: string }[] = [
  { value: "organizer", label: "I will pay this fee." },
  { value: "applicant", label: "Applicant will pay this fee." },
];

export const PROCESSOR_FEE_INFO = "Charged by the payment processor on each payment.";
export const SERVICE_FEE_INFO = "Konfolio's platform fee on each payment.";
export const RECOMMENDED_SERVICE_FEE_PAYER: FeePayer = "organizer";

/* ---------- Publishing ---------- */
/** Why the invoice can't be published yet, or null. Safe to reuse in the publish API. */
export function invoicePublishProblem(
  inv: Pick<Invoice, "items" | "add_ons" | "processor_fee_payer" | "service_fee_payer">,
): string | null {
  const items = inv.items ?? [];
  if (!items.length) return "Add at least one item before publishing.";
  if ([...items, ...(inv.add_ons ?? [])].some((i) => !i.name.trim() || i.price_cents == null)) {
    return "Every item needs a name and a price.";
  }
  if (!inv.processor_fee_payer || !inv.service_fee_payer) {
    return "Choose who pays the processor and service fees.";
  }
  return null;
}

/* ---------- Checkout totals ---------- */
// TODO: confirm against your Stripe pricing. The payment route must recompute these before charging.
export const PROCESSOR_FEE_PERCENT = 0.029;
export const PROCESSOR_FEE_FIXED_CENTS = 30;
export const SERVICE_FEE_CENTS = 500;

export type CartTotals = {
  subtotal: number;
  /** Full fee amounts, whoever pays them */
  processorFee: number;
  serviceFee: number;
  /** What the applicant pays (fees the organizer covers are left out) */
  total: number;
};

export function cartTotals(
  subtotal: number,
  inv: Pick<Invoice, "processor_fee_payer" | "service_fee_payer">,
): CartTotals {
  const processorFee = subtotal > 0 ? Math.round(subtotal * PROCESSOR_FEE_PERCENT) + PROCESSOR_FEE_FIXED_CENTS : 0;
  const serviceFee = subtotal > 0 ? SERVICE_FEE_CENTS : 0;
  const total =
    subtotal +
    (inv.processor_fee_payer === "applicant" ? processorFee : 0) +
    (inv.service_fee_payer === "applicant" ? serviceFee : 0);
  return { subtotal, processorFee, serviceFee, total };
}