import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PAYMENT_COLUMNS, formatMoney, refundableOf, type PaymentRow, type TransactionStatus } from "@/lib/transactions";

const secretKey = process.env.STRIPE_SECRET_KEY;
const stripe = secretKey ? new Stripe(secretKey) : null;

type FullRow = PaymentRow & { organizer_id: string; stripe_payment_intent_id: string | null };

/**
 * Refunds all or part of a payment. Fees are never refunded.
 * Body: { amountCents }. Returns: { status, refundedCents, refundableCents }
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!stripe) {
    return NextResponse.json({ error: "Card processor isn't connected yet." }, { status: 503 });
  }

  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const amountCents: unknown = body?.amountCents;
  if (typeof amountCents !== "number" || !Number.isInteger(amountCents) || amountCents <= 0) {
    return NextResponse.json({ error: "Enter an amount to refund." }, { status: 400 });
  }

  // Read with the user's client: RLS + organizer_id make sure it's their payment
  const { data, error } = await supabase
    .from("invoice_payments")
    .select(`${PAYMENT_COLUMNS}, organizer_id, stripe_payment_intent_id`)
    .eq("id", id)
    .eq("organizer_id", user.id)
    .maybeSingle();
  if (error) {
    console.error("refund: lookup failed", error);
    return NextResponse.json({ error: "Couldn't refund this payment." }, { status: 500 });
  }
  const row = data as unknown as FullRow | null;
  if (!row) return NextResponse.json({ error: "Payment not found." }, { status: 404 });

  if (row.status === "refund_pending") {
    return NextResponse.json({ error: "A refund for this payment is already in progress." }, { status: 409 });
  }
  const max = refundableOf(row);
  if (max === 0) return NextResponse.json({ error: "This payment has already been refunded." }, { status: 409 });
  if (amountCents > max) {
    return NextResponse.json({ error: `You can refund up to ${formatMoney(max)}.` }, { status: 400 });
  }
  if (!row.stripe_payment_intent_id) {
    return NextResponse.json({ error: "This payment can't be refunded online." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const reserved = row.refunded_cents + amountCents;

  // Reserve the amount first; fails if another refund changed this payment in the meantime
  const { data: locked, error: lockError } = await admin
    .from("invoice_payments")
    .update({ refunded_cents: reserved, status: "refund_pending" })
    .eq("id", id)
    .eq("organizer_id", user.id)
    .eq("refunded_cents", row.refunded_cents)
    .neq("status", "refund_pending")
    .select("id")
    .maybeSingle();
  if (lockError) {
    console.error("refund: reserve failed", lockError);
    return NextResponse.json({ error: "Couldn't refund this payment." }, { status: 500 });
  }
  if (!locked) {
    return NextResponse.json({ error: "This payment just changed. Reload and try again." }, { status: 409 });
  }

  /** Puts the row back if Stripe didn't refund */
  const release = () =>
    admin
      .from("invoice_payments")
      .update({ refunded_cents: row.refunded_cents, status: row.status })
      .eq("id", id)
      .eq("refunded_cents", reserved);

  try {
    const refund = await stripe.refunds.create(
      {
        payment_intent: row.stripe_payment_intent_id,
        amount: amountCents,
        reverse_transfer: true, // take the organizer's share back from their connected account
        refund_application_fee: false, // fees are non-refundable
        metadata: { payment_id: id, organizer_id: user.id },
      },
      // Same request retried = same refund, never a second one
      { idempotencyKey: `refund-${id}-${row.refunded_cents}-${amountCents}` },
    );

    if (refund.status === "failed" || refund.status === "canceled") {
      await release();
      return NextResponse.json({ error: "The refund didn't go through." }, { status: 400 });
    }

    // Pending refunds stay "refund_pending" until Stripe's webhook confirms them
    const status: TransactionStatus =
      refund.status === "succeeded"
        ? reserved >= row.amount_cents - row.fee_cents
          ? "refunded"
          : "partially_refunded"
        : "refund_pending";

    if (status !== "refund_pending") {
      await admin.from("invoice_payments").update({ status }).eq("id", id);
    }

    return NextResponse.json({
      status,
      refundedCents: reserved,
      refundableCents: refundableOf({ ...row, refunded_cents: reserved }),
    });
  } catch (err) {
    await release();
    if (err instanceof Stripe.errors.StripeError && err.type === "StripeInvalidRequestError") {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("refund: Stripe error", err);
    return NextResponse.json({ error: "Couldn't refund this payment. Try again." }, { status: 500 });
  }
}