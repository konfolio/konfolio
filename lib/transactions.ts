export type TransactionStatus = "paid" | "partially_refunded" | "refund_pending" | "refunded";

/** What the Transactions modal shows */
export type Transaction = {
  id: string;
  createdAt: string;
  fromName: string;
  fromBusiness: string | null;
  toName: string;
  formTitle: string;
  amountCents: number;
  refundedCents: number;
  /** Most that can still be refunded (fees excluded) */
  refundableCents: number;
  cardLast4: string | null;
  status: TransactionStatus;
};

/** Returned by POST /api/transactions/[id]/refund */
export type RefundResult = Pick<Transaction, "status" | "refundedCents" | "refundableCents">;

/** invoice_payments row, as selected with PAYMENT_COLUMNS */
export type PaymentRow = {
  id: string;
  created_at: string;
  payer_first_name: string;
  payer_last_name: string;
  payer_business_name: string | null;
  payee_name: string;
  amount_cents: number;
  fee_cents: number;
  refunded_cents: number;
  card_last4: string | null;
  status: TransactionStatus;
  invoices: { title: string | null } | { title: string | null }[] | null;
};

export const PAYMENT_COLUMNS =
  "id, created_at, payer_first_name, payer_last_name, payer_business_name, payee_name, amount_cents, fee_cents, refunded_cents, card_last4, status, invoices(title)";

/** Fees are non-refundable */
export const refundableOf = (row: Pick<PaymentRow, "amount_cents" | "fee_cents" | "refunded_cents">) =>
  Math.max(0, row.amount_cents - row.fee_cents - row.refunded_cents);

export function toTransaction(row: PaymentRow): Transaction {
  const invoice = Array.isArray(row.invoices) ? row.invoices[0] : row.invoices;
  return {
    id: row.id,
    createdAt: row.created_at,
    fromName: `${row.payer_first_name} ${row.payer_last_name}`.trim() || "Unknown",
    fromBusiness: row.payer_business_name?.trim() || null,
    toName: row.payee_name,
    formTitle: invoice?.title || "Untitled Invoice Form",
    amountCents: row.amount_cents,
    refundedCents: row.refunded_cents,
    refundableCents: refundableOf(row),
    cardLast4: row.card_last4,
    status: row.status,
  };
}

export const formatMoney = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);