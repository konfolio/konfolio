import { NextResponse } from "next/server";
import {
  DEFAULT_TAB,
  INVOICE_COLUMNS,
  clean,
  createAdminClient,
  getSignedInUser,
  isDateString,
  jsonError,
  ownsForm,
  toClientInvoice,
} from "@/lib/invoices/server";

export async function POST(req: Request) {
  try {
    const user = await getSignedInUser();
    if (!user) return jsonError("Unauthorized", 401);

    const body = await req.json().catch(() => null);
    const title = clean(body?.name);
    if (!title) return jsonError("Invoice name is required", 400);

    const dueDate = body?.dueDate ? body.dueDate : null;
    if (dueDate !== null && !isDateString(dueDate)) return jsonError("Due date must be YYYY-MM-DD", 400);

    const formId = clean(body?.formId) || null;
    const db = createAdminClient();
    if (formId && !(await ownsForm(db, formId, user.id))) return jsonError("Form not found", 404);

    const { data, error } = await db
      .from("alley_invoices")
      .insert({
        organizer_id: user.id,
        title,
        status: "draft",
        due_date: dueDate,
        form_id: formId,
        tab: formId ? clean(body?.tab) || DEFAULT_TAB : null,
        allow_unlisted: formId ? Boolean(body?.allowUnlisted) : false,
      })
      .select(INVOICE_COLUMNS)
      .single();

    if (error) throw error;

    return NextResponse.json({ invoiceId: data.id, invoice: toClientInvoice(data) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/invoices/create failed:", err);
    return jsonError("Unable to create invoice", 500);
  }
}