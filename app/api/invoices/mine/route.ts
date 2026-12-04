import { NextResponse } from "next/server";
import { publicFormUrl } from "@/lib/publicFormUrls";
import {
  INVOICE_COLUMNS,
  createAdminClient,
  getSignedInUser,
  jsonError,
  toClientInvoice,
} from "@/lib/invoices/server";

export async function GET() {
  try {
    const user = await getSignedInUser();
    if (!user) return jsonError("Unauthorized", 401);

    const db = createAdminClient();

    const { data: invoices, error } = await db
      .from("alley_invoices")
      .select(INVOICE_COLUMNS)
      .eq("organizer_id", user.id)
      .order("created_at", { ascending: false });
    if (error) throw error;

    const ids = (invoices ?? []).map((i) => i.id);
    const counts: Record<string, number> = {};

    if (ids.length) {
      const { data: payments, error: paymentsError } = await db
        .from("alley_invoice_payments")
        .select("invoice_id")
        .in("invoice_id", ids);
      if (paymentsError) throw paymentsError;
      for (const p of payments ?? []) counts[p.invoice_id] = (counts[p.invoice_id] ?? 0) + 1;
    }

    const { data: profile } = await db.from("profiles").select("business_slug").eq("id", user.id).maybeSingle();
    const organizerSlug = profile?.business_slug || null;

    return NextResponse.json({
      invoices: (invoices ?? []).map((row) => ({
        ...toClientInvoice(row),
        title: row.title || "Untitled Invoice Form",
        public_url: organizerSlug && row.slug ? publicFormUrl(organizerSlug, row.slug) : null,
        payments_count: counts[row.id] ?? 0,
      })),
    });
  } catch (err) {
    console.error("GET /api/invoices/mine failed:", err);
    return jsonError("Unable to load invoices", 500);
  }
}