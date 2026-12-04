import { NextResponse } from "next/server";
import {
  clean,
  createAdminClient,
  findMatchingApplication,
  getSignedInUser,
  isEmail,
  jsonError,
  type Payer,
} from "@/lib/invoices/server";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return jsonError("Invalid request body", 400);

    const invoiceId = clean(body.invoiceId);
    if (!invoiceId) return jsonError("Missing invoiceId", 400);

    const payer: Payer = {
      first_name: clean(body.firstName),
      last_name: clean(body.lastName),
      business_name: clean(body.businessName),
      email: clean(body.email).toLowerCase(),
    };
    if (Object.values(payer).some((v) => !v)) {
      return jsonError("First name, last name, business name, and email are required.", 400);
    }
    if (!isEmail(payer.email)) return jsonError("Enter a valid email.", 400);

    const user = await getSignedInUser();
    if (!user) return jsonError("You must be logged in to pay.", 401);

    const db = createAdminClient();

    const { data: invoice, error } = await db
      .from("alley_invoices")
      .select("id, status, form_id, tab, allow_unlisted, payment_limit")
      .eq("id", invoiceId)
      .maybeSingle();
    if (error) throw error;
    if (!invoice) return jsonError("Invoice not found", 404);
    if (invoice.status !== "receiving") return jsonError("This invoice is no longer accepting payments.", 403);

    if (invoice.payment_limit) {
      const { count, error: countError } = await db
        .from("alley_invoice_payments")
        .select("id", { count: "exact", head: true })
        .eq("invoice_id", invoiceId)
        .neq("status", "failed");
      if (countError) throw countError;
      if ((count ?? 0) >= invoice.payment_limit) return jsonError("This invoice has reached its payment limit.", 403);
    }

    const matchedApplicationId = invoice.form_id
      ? await findMatchingApplication(db, invoice.form_id, invoice.tab, user.id, payer)
      : null;

    if (invoice.form_id && !invoice.allow_unlisted && !matchedApplicationId) {
      return jsonError(
        "We couldn't find your application for this event. Use the same name and email you applied with.",
        403,
      );
    }

    // TODO: charge the card / verify proof of payment here.
    // Price the items on the server. Never trust totals sent from the browser.
    const { data: payment, error: insertError } = await db
      .from("alley_invoice_payments")
      .insert({
        invoice_id: invoiceId,
        payer_id: user.id,
        ...payer,
        method: clean(body.method) || null,
        proof_url: clean(body.proofUrl) || null,
        note: clean(body.note) || null,
        status: "pending",
        matched_application_id: matchedApplicationId,
      })
      .select("id")
      .single();

    if (insertError?.code === "23505") return jsonError("already_paid", 409);
    if (insertError) throw insertError;

    return NextResponse.json({ success: true, paymentId: payment.id });
  } catch (err) {
    console.error("POST /api/invoices/pay failed:", err);
    return jsonError("Unable to submit payment. Try again.", 500);
  }
}