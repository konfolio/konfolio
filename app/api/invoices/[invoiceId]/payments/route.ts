import { NextResponse } from "next/server";
import { createAdminClient, getSignedInUser, jsonError } from "@/lib/invoices/server";

export async function GET(_req: Request, { params }: { params: Promise<{ invoiceId: string }> }) {
  try {
    const { invoiceId } = await params;
    const user = await getSignedInUser();
    if (!user) return jsonError("Unauthorized", 401);

    const db = createAdminClient();

    // Verify ownership before reading payer data
    const { data: invoice, error: invoiceError } = await db
      .from("alley_invoices")
      .select("id")
      .eq("id", invoiceId)
      .eq("organizer_id", user.id)
      .maybeSingle();
    if (invoiceError) throw invoiceError;
    if (!invoice) return jsonError("Invoice not found", 404);

    const { data, error } = await db
      .from("alley_invoice_payments")
      .select(
        "id, status, created_at, payer_id, first_name, last_name, business_name, email, items, amount_cents, method, proof_url, note, matched_application_id",
      )
      .eq("invoice_id", invoiceId)
      .order("created_at", { ascending: false });
    if (error) throw error;

    const payments = (data ?? []).map((row) => ({
      id: row.id,
      status: row.status,
      createdAt: row.created_at,
      amountCents: row.amount_cents,
      method: row.method,
      proofUrl: row.proof_url,
      note: row.note ?? "",
      items: Array.isArray(row.items) ? row.items : [],
      matchedApplicationId: row.matched_application_id,
      /** False when the payer wasn't found in the tracked form tab */
      listed: Boolean(row.matched_application_id),
      payer: {
        id: row.payer_id,
        firstName: row.first_name,
        lastName: row.last_name,
        businessName: row.business_name,
        email: row.email,
      },
    }));

    return NextResponse.json({ payments });
  } catch (err) {
    console.error("GET /api/invoices/[invoiceId]/payments failed:", err);
    return jsonError("Unable to load payments", 500);
  }
}