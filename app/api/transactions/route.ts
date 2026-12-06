import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PAYMENT_COLUMNS, toTransaction, type PaymentRow } from "@/lib/transactions";

/** The signed-in organizer's payments, newest first */
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  const { data, error } = await supabase
    .from("invoice_payments")
    .select(PAYMENT_COLUMNS)
    .eq("organizer_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    console.error("transactions: load failed", error);
    return NextResponse.json({ error: "Couldn't load transactions." }, { status: 500 });
  }

  const rows = (data ?? []) as unknown as PaymentRow[];
  return NextResponse.json({ transactions: rows.map(toTransaction) });
}