import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const secretKey = process.env.STRIPE_SECRET_KEY;
const stripe = secretKey ? new Stripe(secretKey) : null;

type AccountType = "checking" | "debit";

const LABELS: Record<AccountType, string> = {
  checking: "Checking Card",
  debit: "Debit Card",
};

const isAccountType = (v: unknown): v is AccountType => v === "checking" || v === "debit";

/**
 * Saves the organizer's payout card.
 * Body: { token, type }. `token` is a Stripe card token made in the browser (raw card data never reaches here).
 * Returns: { payoutCard: { label, last4 } }
 */
export async function POST(req: Request) {
  if (!stripe) {
    return NextResponse.json({ error: "Card processor isn't connected yet." }, { status: 503 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const token: unknown = body?.token;
  const type: unknown = body?.type;
  if (typeof token !== "string" || !token.startsWith("tok_") || !isAccountType(type)) {
    return NextResponse.json({ error: "Invalid card details." }, { status: 400 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("stripe_account_id")
    .eq("id", user.id)
    .single();
  if (profileError) {
    console.error("payout-card: profile lookup failed", profileError);
    return NextResponse.json({ error: "Couldn't save the card." }, { status: 500 });
  }

  const accountId = profile?.stripe_account_id;
  if (!accountId) {
    // Connected accounts need identity verification, so they're created during payout onboarding, not here
    return NextResponse.json({ error: "Finish setting up payouts before adding a card." }, { status: 409 });
  }

  try {
    // Becomes the default payout destination for USD
    const external = await stripe.accounts.createExternalAccount(accountId, {
      external_account: token,
      default_for_currency: true,
    });

    if (external.object !== "card") {
      return NextResponse.json({ error: "Please add a debit card." }, { status: 400 });
    }

    // Best effort: remove older cards so only the new one is on file
    const { data: cards } = await stripe.accounts.listExternalAccounts(accountId, { object: "card", limit: 100 });
    await Promise.allSettled(
      cards
        .filter((c) => c.id !== external.id)
        .map((c) => stripe.accounts.deleteExternalAccount(accountId, c.id)),
    );

    const payoutCard = { label: LABELS[type], last4: external.last4 };

    const { error: updateError } = await supabase
      .from("profiles")
      .update({ payout_card_label: payoutCard.label, payout_card_last4: payoutCard.last4 })
      .eq("id", user.id);
    if (updateError) {
      // Stripe already has the card; the display copy will catch up on the next save
      console.error("payout-card: profile update failed", updateError);
    }

    return NextResponse.json({ payoutCard });
  } catch (err) {
    if (err instanceof Stripe.errors.StripeError && (err.type === "StripeCardError" || err.type === "StripeInvalidRequestError")) {
      // e.g. credit/prepaid card, unsupported bank, expired token
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("payout-card: Stripe error", err);
    return NextResponse.json({ error: "Couldn't save the card. Try again." }, { status: 500 });
  }
}