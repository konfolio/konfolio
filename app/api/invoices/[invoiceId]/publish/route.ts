import { NextResponse } from "next/server";
import { createPublicFormsAdminClient, findOrganizer } from "@/lib/publicFormLookup";
import { publicFormUrl } from "@/lib/publicFormUrls";
import { getSignedInUser, jsonError } from "@/lib/invoices/server";

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export async function POST(_req: Request, { params }: { params: Promise<{ invoiceId: string }> }) {
  try {
    const { invoiceId } = await params;
    const user = await getSignedInUser();
    if (!user) return jsonError("Unauthorized", 401);

    const db = createPublicFormsAdminClient();

    const { data: invoice, error: invoiceError } = await db
      .from("alley_invoices")
      .select("id, organizer_id, title, slug, status, published_at")
      .eq("id", invoiceId)
      .maybeSingle();

    if (invoiceError) throw invoiceError;
    if (!invoice) return jsonError("Invoice not found", 404);
    if (invoice.organizer_id !== user.id) return jsonError("Forbidden", 403);

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("business_slug")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;

    const organizerSlug = profile?.business_slug;
    if (!organizerSlug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(organizerSlug)) {
      return jsonError("Set a valid business URL in your organizer profile before publishing.", 400);
    }

    const owner = await findOrganizer(db, organizerSlug);
    if (!owner || owner.id !== user.id) return jsonError("Organizer URL is not unique", 409);

    // Keep the existing URL when republishing
    const baseSlug = invoice.slug || slugify(invoice.title || "") || `invoice-${invoice.id.slice(0, 8)}`;
    let candidate = baseSlug;

    for (let attempt = 0; attempt < 100; attempt += 1) {
      const { data: claim, error: claimError } = await db
        .from("public_url_claims")
        .select("resource_kind, resource_id")
        .eq("owner_id", user.id)
        .eq("slug", candidate)
        .maybeSingle();
      if (claimError) throw claimError;

      const ours = claim?.resource_kind === "invoice" && claim.resource_id === invoice.id;

      if (claim && !ours) {
        if (invoice.slug) return jsonError("This invoice URL is already reserved. Refresh and try again.", 409);
        candidate = `${baseSlug}-${attempt + 2}`;
        continue;
      }

      // Reserve the URL (forms and invoices share one URL space per organizer)
      let claimedNow = false;
      if (!claim) {
        const { error: insertError } = await db.from("public_url_claims").insert({
          owner_id: user.id,
          slug: candidate,
          resource_kind: "invoice",
          resource_id: invoice.id,
        });
        if (insertError?.code === "23505") {
          if (invoice.slug) return jsonError("This invoice URL is already reserved. Refresh and try again.", 409);
          candidate = `${baseSlug}-${attempt + 2}`;
          continue;
        }
        if (insertError) throw insertError;
        claimedNow = true;
      }

      const now = new Date().toISOString();
      let update = db
        .from("alley_invoices")
        .update({ slug: candidate, status: "receiving", published_at: invoice.published_at || now, updated_at: now })
        .eq("id", invoice.id)
        .eq("organizer_id", user.id);

      // Don't overwrite a simultaneous change
      update = invoice.slug === null ? update.is("slug", null) : update.eq("slug", invoice.slug);

      const { data: updated, error: updateError } = await update
        .select("id, organizer_id, title, slug, status, published_at, updated_at")
        .maybeSingle();

      if (updateError || !updated) {
        if (claimedNow) {
          await db
            .from("public_url_claims")
            .delete()
            .eq("owner_id", user.id)
            .eq("slug", candidate)
            .eq("resource_id", invoice.id);
        }
        if (updateError) throw updateError;
        return jsonError("The invoice changed while publishing. Refresh and try again.", 409);
      }

      const publicUrl = publicFormUrl(organizerSlug, updated.slug);

      return NextResponse.json(
        {
          invoice: { ...updated, organizer_slug: organizerSlug, public_url: publicUrl },
          publicUrl,
          public_url: publicUrl,
          status: updated.status,
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    return jsonError("Could not reserve an invoice URL. Try a different title.", 409);
  } catch (err) {
    console.error("POST /api/invoices/[invoiceId]/publish failed:", err);
    return jsonError("Failed to publish invoice", 500);
  }
}