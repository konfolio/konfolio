import { NextResponse } from "next/server";
import { DEFAULT_TAB, createAdminClient, getSignedInUser, jsonError } from "@/lib/invoices/server";

export async function GET() {
  try {
    const user = await getSignedInUser();
    if (!user) return jsonError("Unauthorized", 401);

    const { data, error } = await createAdminClient()
      .from("alley_forms")
      .select("id, title")
      .eq("organizer_id", user.id)
      .order("created_at", { ascending: false });
    if (error) throw error;

    return NextResponse.json({
      forms: (data ?? []).map((f) => ({
        id: f.id,
        title: f.title || "Untitled Form",
        tabs: [DEFAULT_TAB], // add more once tabs exist
      })),
    });
  } catch (err) {
    console.error("GET /api/invoices/forms failed:", err);
    return jsonError("Unable to load forms", 500);
  }
}