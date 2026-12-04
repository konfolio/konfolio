import { NextResponse } from "next/server";
import {
  DEFAULT_TAB,
  INVOICE_COLUMNS,
  clean,
  createAdminClient,
  getSignedInUser,
  isDateString,
  isValidStatus,
  jsonError,
  ownsForm,
  toClientInvoice,
} from "@/lib/invoices/server";

type Params = { params: Promise<{ invoiceId: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { invoiceId } = await params;
    const user = await getSignedInUser();
    if (!user) return jsonError("Unauthorized", 401);

    const db = createAdminClient();
    const { data: invoice, error } = await db
      .from("alley_invoices")
      .select(INVOICE_COLUMNS)
      .eq("id", invoiceId)
      .eq("organizer_id", user.id)
      .maybeSingle();

    if (error) throw error;
    if (!invoice) return jsonError("Invoice not found", 404);

    const { count, error: countError } = await db
      .from("alley_invoice_payments")
      .select("id", { count: "exact", head: true })
      .eq("invoice_id", invoiceId);
    if (countError) throw countError;

    return NextResponse.json({ invoice: toClientInvoice(invoice), applicationCount: count ?? 0 });
  } catch (err) {
    console.error("GET /api/invoices/[invoiceId] failed:", err);
    return jsonError("Unable to load invoice", 500);
  }
}

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { invoiceId } = await params;
    const user = await getSignedInUser();
    if (!user) return jsonError("Unauthorized", 401);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return jsonError("Missing request body", 400);

    const db = createAdminClient();
    const updates: Record<string, unknown> = {};

    if ("title" in body) {
      const title = clean(body.title);
      if (!title) return jsonError("Title is required", 400);
      updates.title = title;
    }

    if ("description" in body) updates.description = clean(body.description) || null;
    if ("event_address" in body) updates.event_address = clean(body.event_address) || null;
    if ("cover_image_url" in body) updates.cover_image_url = clean(body.cover_image_url) || null;
    if ("show_cover" in body) updates.show_cover = Boolean(body.show_cover);

    if ("due_date" in body) {
      if (body.due_date === null || body.due_date === "") updates.due_date = null;
      else if (isDateString(body.due_date)) updates.due_date = body.due_date;
      else return jsonError("Due date must be YYYY-MM-DD", 400);
    }

    if ("tags" in body) {
      if (!Array.isArray(body.tags)) return jsonError("tags must be an array", 400);
      updates.tags = body.tags.map(clean).filter(Boolean);
    }

    if ("payment_limit" in body) {
      const raw = body.payment_limit;
      if (raw === null || raw === "") updates.payment_limit = null;
      else {
        const n = Number(raw);
        if (!Number.isInteger(n) || n <= 0) return jsonError("Limit must be a positive whole number", 400);
        updates.payment_limit = n;
      }
    }

    // Payment tracking
    if ("form_id" in body) {
      const formId = clean(body.form_id) || null;
      if (formId && !(await ownsForm(db, formId, user.id))) return jsonError("Form not found", 404);
      updates.form_id = formId;
      if (!formId) {
        updates.tab = null;
        updates.allow_unlisted = false;
      }
    }
    if ("tab" in body && updates.form_id !== null) updates.tab = clean(body.tab) || DEFAULT_TAB;
    if ("allow_unlisted" in body && updates.form_id !== null) updates.allow_unlisted = Boolean(body.allow_unlisted);

    if ("status" in body) {
      if (!isValidStatus(body.status)) return jsonError("Invalid status", 400);
      updates.status = body.status;
    }

    if (Object.keys(updates).length === 0) return jsonError("Nothing to update", 400);
    updates.updated_at = new Date().toISOString();

    const { data, error } = await db
      .from("alley_invoices")
      .update(updates)
      .eq("id", invoiceId)
      .eq("organizer_id", user.id)
      .select(INVOICE_COLUMNS)
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError("Invoice not found", 404);

    return NextResponse.json({ invoice: toClientInvoice(data) });
  } catch (err) {
    console.error("PATCH /api/invoices/[invoiceId] failed:", err);
    return jsonError("Unable to save invoice", 500);
  }
}

// Duplicate as an unpublished draft, with no payments or public URL
export async function POST(_req: Request, { params }: Params) {
  try {
    const { invoiceId } = await params;
    const user = await getSignedInUser();
    if (!user) return jsonError("Unauthorized", 401);

    const db = createAdminClient();
    const { data: source, error } = await db
      .from("alley_invoices")
      .select(
        "title, description, due_date, event_address, cover_image_url, show_cover, tags, form_id, tab, allow_unlisted, payment_limit",
      )
      .eq("id", invoiceId)
      .eq("organizer_id", user.id)
      .maybeSingle();

    if (error) throw error;
    if (!source) return jsonError("Invoice not found", 404);

    const { data: copy, error: insertError } = await db
      .from("alley_invoices")
      .insert({
        ...source,
        organizer_id: user.id,
        title: `${source.title || "Untitled Invoice Form"} (Copy)`,
        status: "draft",
        slug: null,
        published_at: null,
      })
      .select("id")
      .single();

    if (insertError) throw insertError;
    return NextResponse.json({ invoiceId: copy.id }, { status: 201 });
  } catch (err) {
    console.error("Duplicate invoice failed:", err);
    return jsonError("Unable to duplicate invoice", 500);
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { invoiceId } = await params;
    const user = await getSignedInUser();
    if (!user) return jsonError("Unauthorized", 401);

    const db = createAdminClient();

    // Keep payment records: invoices with payments can only be closed
    const { count, error: countError } = await db
      .from("alley_invoice_payments")
      .select("id", { count: "exact", head: true })
      .eq("invoice_id", invoiceId);
    if (countError) throw countError;
    if (count) return jsonError("This invoice has payments. Close it instead of deleting it.", 409);

    const { data, error } = await db
      .from("alley_invoices")
      .delete()
      .eq("id", invoiceId)
      .eq("organizer_id", user.id)
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError("Invoice not found", 404);

    await db.from("public_url_claims").delete().eq("resource_kind", "invoice").eq("resource_id", invoiceId);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Delete invoice failed:", err);
    return jsonError("Unable to delete invoice", 500);
  }
}