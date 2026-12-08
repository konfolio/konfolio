import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }

  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function isValidUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const formId = body?.formId;
    const visitorId = body?.visitorId;

    if (!isValidUuid(formId) || !isValidUuid(visitorId)) {
      return NextResponse.json(
        { error: "Invalid form or visitor id" },
        { status: 400 },
      );
    }

    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("track_organizer_form_visit", {
      p_form_id: formId,
      p_visitor_id: visitorId,
    });

    if (error) {
      console.error("[TRACK ORGANIZER VISIT ERROR]", error);
      return NextResponse.json(
        { error: "Failed to track visit" },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Public form not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[TRACK ORGANIZER VISIT ROUTE ERROR]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
