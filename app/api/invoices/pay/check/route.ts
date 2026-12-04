import { NextResponse } from "next/server";
import { createAdminClient, getSignedInUser } from "@/lib/invoices/server";

export async function GET(req: Request) {
  const invoiceId = new URL(req.url).searchParams.get("invoiceId");
  const user = await getSignedInUser();
  if (!user || !invoiceId) return NextResponse.json({ paid: false });

  const { data } = await createAdminClient()
    .from("alley_invoice_payments")
    .select("id")
    .eq("invoice_id", invoiceId)
    .eq("payer_id", user.id)
    .neq("status", "failed")
    .maybeSingle();

  return NextResponse.json({ paid: Boolean(data) });
}