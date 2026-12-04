import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const DEFAULT_TAB = "All Submissions";

/** Columns the editor reads, plus the linked form's title */
export const INVOICE_COLUMNS = `
  id, organizer_id, title, description, slug, status, due_date, event_address,
  cover_image_url, show_cover, tags, form_id, tab, allow_unlisted, payment_limit,
  published_at, created_at, updated_at,
  linked_form:alley_forms!form_id ( title )
`;

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, serviceRoleKey);
}

export async function getSignedInUser() {
  const auth = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await auth.auth.getUser();
  return error ? null : user;
}

export const jsonError = (error: string, status: number) => NextResponse.json({ error }, { status });

export const isValidStatus = (v: unknown): v is "draft" | "receiving" | "closed" =>
  v === "draft" || v === "receiving" || v === "closed";

export const isDateString = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** Trimmed string, or "" */
export const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Shapes an invoice row for the client */
export function toClientInvoice(row: Record<string, any>) {
  const { linked_form, ...rest } = row;
  const form = Array.isArray(linked_form) ? linked_form[0] : linked_form;
  return {
    ...rest,
    tags: Array.isArray(rest.tags) ? rest.tags : [],
    show_cover: rest.show_cover ?? true,
    allow_unlisted: Boolean(rest.allow_unlisted),
    form_title: form?.title ?? null,
  };
}

/** True if the user owns the form (checked before linking an invoice to it) */
export async function ownsForm(db: SupabaseClient, formId: string, userId: string) {
  const { data, error } = await db
    .from("alley_forms")
    .select("id")
    .eq("id", formId)
    .eq("organizer_id", userId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export type Payer = { first_name: string; last_name: string; business_name: string; email: string };

/**
 * Finds the payer's application in the tracked form tab.
 * Same account first, then email + first + last name (case-insensitive).
 */
export async function findMatchingApplication(
  db: SupabaseClient,
  formId: string,
  tab: string | null,
  userId: string,
  payer: Payer,
): Promise<string | null> {
  const { data: form, error: formError } = await db
    .from("alley_forms")
    .select("fields")
    .eq("id", formId)
    .maybeSingle();
  if (formError) throw formError;

  const fields: { id?: string; field_key?: string }[] = form?.fields ?? [];
  const fieldId = (key: string) => fields.find((f) => f.field_key === key)?.id;

  // Submitted answers are keyed by field id; older ones by field_key
  const answer = (answers: Record<string, unknown> | null, key: string) => {
    const id = fieldId(key);
    const raw = id && answers && id in answers ? answers[id] : answers?.[key];
    return typeof raw === "string" ? raw.trim().toLowerCase() : "";
  };

  let query = db.from("alley_applications").select("id, applicant_id, answers").eq("form_id", formId);
  // TODO: map tab names to however your tabs filter applications
  if (tab && tab !== DEFAULT_TAB) query = query.eq("status", tab.toLowerCase());

  const { data: apps, error } = await query;
  if (error) throw error;

  const sameAccount = apps?.find((a) => a.applicant_id === userId);
  if (sameAccount) return sameAccount.id;

  const match = apps?.find(
    (a) =>
      answer(a.answers, "email") === payer.email.toLowerCase() &&
      answer(a.answers, "first_name") === payer.first_name.toLowerCase() &&
      answer(a.answers, "last_name") === payer.last_name.toLowerCase(),
  );
  return match?.id ?? null;
}