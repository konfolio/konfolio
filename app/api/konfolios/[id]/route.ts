import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import type { SupabaseClient } from "@supabase/supabase-js"

type Template = "square" | "portrait" | "shared"
type Status = "draft" | "published"

function isTemplate(x: any): x is Template {
  return x === "square" || x === "portrait" || x === "shared"
}
function isStatus(x: any): x is Status {
  return x === "draft" || x === "published"
}

function getBearerToken(req: Request) {
  const authHeader = req.headers.get("authorization") || ""
  if (!authHeader.startsWith("Bearer ")) return null
  return authHeader.slice("Bearer ".length).trim()
}

function supabaseAuthed(token: string) {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    }
  )
}

function slugify(input: string) {
  return String(input ?? "")
    .trim()
    .toLowerCase()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  if (!id) return NextResponse.json({ error: "Missing id param" }, { status: 400 })

  const token = getBearerToken(req)

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  let userId: string | null = null

  if (token) {
    const { data: userRes } = await supabaseAdmin.auth.getUser(token)
    userId = userRes?.user?.id ?? null
  }

  const { data, error } = await supabaseAdmin
    .from("konfolios")
    .select(
      "id, user_id, template, status, updated_at, content, explore_enabled, portfolio_name, portfolio_slug"
    )
    .eq("id", id)
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!data) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  const isOwner = userId === data.user_id
  const isPublished = data.status === "published"

  if (!isOwner && !isPublished) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  return NextResponse.json({
    id: data.id,
    template: data.template,
    status: data.status,
    updatedAt: data.updated_at,
    exploreEnabled: (data as any).explore_enabled,
    portfolioName: (data as any).portfolio_name,
    portfolioSlug: (data as any).portfolio_slug,
    content: data.content,
  })
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = getBearerToken(req)
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  if (!id) return NextResponse.json({ error: "Missing id param" }, { status: 400 })

  const supabase = supabaseAuthed(token)

  const { data: auth, error: authErr } = await supabase.auth.getUser()
  if (authErr || !auth?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  // Since RLS is disabled, manually verify ownership before allowing updates.
  const { data: existingKonfolio, error: existingErr } = await supabase
    .from("konfolios")
    .select("id, user_id")
    .eq("id", id)
    .maybeSingle()

  if (existingErr) {
    return NextResponse.json({ error: existingErr.message }, { status: 500 })
  }

  if (!existingKonfolio || existingKonfolio.user_id !== auth.user.id) {
    return NextResponse.json({ error: "Konfolio not found" }, { status: 404 })
  }

  const patch: Record<string, any> = {}

  if (body.template !== undefined) {
    if (!isTemplate(body.template)) {
      return NextResponse.json({ error: "Invalid template" }, { status: 400 })
    }

    patch.template = body.template
  }

  if (body.status !== undefined) {
    if (!isStatus(body.status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 })
    }

    patch.status = body.status
  }

  if (body.content !== undefined) {
    patch.content = body.content
  }

  if (body.explore_enabled !== undefined) {
    if (typeof body.explore_enabled !== "boolean") {
      return NextResponse.json(
        { error: "explore_enabled must be a boolean" },
        { status: 400 }
      )
    }

    patch.explore_enabled = body.explore_enabled
  }

  // Main case: whenever portfolio_name changes, automatically generate portfolio_slug.
  if (body.portfolio_name !== undefined) {
    if (typeof body.portfolio_name !== "string") {
      return NextResponse.json(
        { error: "portfolio_name must be a string" },
        { status: 400 }
      )
    }

    const trimmed = body.portfolio_name.trim()

    if (!trimmed) {
      return NextResponse.json(
        { error: "Portfolio name cannot be empty" },
        { status: 400 }
      )
    }

    const normalizedSlug = slugify(trimmed)

    if (!normalizedSlug) {
      return NextResponse.json(
        { error: "Portfolio name must include letters or numbers" },
        { status: 400 }
      )
    }

    // Check duplicate URL slug only within this user/business.
    // This blocks names like "Summer Collection" and "summer-collection"
    // from producing the same URL.
    const { data: duplicateSlug, error: duplicateSlugErr } = await supabase
      .from("konfolios")
      .select("id")
      .eq("user_id", auth.user.id)
      .eq("portfolio_slug", normalizedSlug)
      .neq("id", id)
      .limit(1)
      .maybeSingle()

    if (duplicateSlugErr) {
      return NextResponse.json({ error: duplicateSlugErr.message }, { status: 500 })
    }

    if (duplicateSlug) {
      return NextResponse.json(
        { error: "That Konfolio name is already in use" },
        { status: 409 }
      )
    }

    patch.portfolio_name = trimmed
    patch.portfolio_slug = normalizedSlug
  }

  // Optional case: if some part of your frontend sends portfolio_slug directly.
  // If portfolio_name was sent, we ignore this because the slug should come from the name.
  if (body.portfolio_slug !== undefined && body.portfolio_name === undefined) {
    if (typeof body.portfolio_slug !== "string") {
      return NextResponse.json(
        { error: "portfolio_slug must be a string" },
        { status: 400 }
      )
    }

    const normalized = slugify(body.portfolio_slug)

    if (!normalized) {
      return NextResponse.json(
        { error: "Portfolio slug cannot be empty" },
        { status: 400 }
      )
    }

    const { data: duplicate, error: duplicateErr } = await supabase
      .from("konfolios")
      .select("id")
      .eq("user_id", auth.user.id)
      .eq("portfolio_slug", normalized)
      .neq("id", id)
      .limit(1)
      .maybeSingle()

    if (duplicateErr) {
      return NextResponse.json({ error: duplicateErr.message }, { status: 500 })
    }

    if (duplicate) {
      return NextResponse.json(
        { error: "That URL slug is already in use" },
        { status: 409 }
      )
    }

    patch.portfolio_slug = normalized
  }

  if (patch.status === "draft") {
    patch.explore_enabled = false
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 })
  }

  const { data, error } = await supabase
    .from("konfolios")
    .update(patch)
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select(
      "id, template, status, updated_at, content, explore_enabled, portfolio_name, portfolio_slug"
    )
    .single()

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "That Konfolio name is already in use" },
        { status: 409 }
      )
    }

    const status = error.code === "PGRST116" ? 404 : 500

    return NextResponse.json(
      { error: status === 404 ? "Not found" : error.message },
      { status }
    )
  }
  

  return NextResponse.json({
    id: data.id,
    template: data.template,
    status: data.status,
    updatedAt: data.updated_at,
    exploreEnabled: (data as any).explore_enabled,
    portfolioName: (data as any).portfolio_name,
    portfolioSlug: (data as any).portfolio_slug,
    content: data.content,
  })
}
async function deleteStoragePrefix(
  supabaseAdmin: SupabaseClient,
  bucket: string,
  prefix: string
) {
  const toDelete: string[] = []

  async function walk(path: string) {
    const { data, error } = await supabaseAdmin.storage.from(bucket).list(path, {
      limit: 1000,
      offset: 0,
      sortBy: { column: "name", order: "asc" },
    })

    if (error) throw error
    if (!data) return

    for (const item of data) {
      const full = path ? `${path}/${item.name}` : item.name

      // Files usually have an id. Folders usually do not.
      if ((item as any).id) {
        toDelete.push(full)
      } else {
        await walk(full)
      }
    }
  }

  await walk(prefix)

  if (toDelete.length === 0) {
    return { deleted: 0 }
  }

  const { error: removeErr } = await supabaseAdmin.storage
    .from(bucket)
    .remove(toDelete)

  if (removeErr) throw removeErr

  return { deleted: toDelete.length }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = getBearerToken(req)

  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params

  if (!id) {
    return NextResponse.json({ error: "Missing id param" }, { status: 400 })
  }

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: userRes, error: userErr } =
    await supabaseAdmin.auth.getUser(token)

  const user = userRes?.user

  if (userErr || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { data: konfolio, error: konfolioErr } = await supabaseAdmin
    .from("konfolios")
    .select("id, user_id, status")
    .eq("id", id)
    .maybeSingle()

  if (konfolioErr) {
    return NextResponse.json({ error: konfolioErr.message }, { status: 500 })
  }

  if (!konfolio || konfolio.user_id !== user.id) {
    return NextResponse.json({ error: "Konfolio not found" }, { status: 404 })
  }

  const prefix = `${user.id}/${id}`
  let deletedStorageObjects = 0

  try {
    const res = await deleteStoragePrefix(
      supabaseAdmin,
      "konfolio-images",
      prefix
    )

    deletedStorageObjects = res.deleted
  } catch (e: any) {
    console.warn("Storage cleanup failed:", e?.message ?? e)
  }

  const { data, error } = await supabaseAdmin
    .from("konfolios")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    deletedCount: data?.length ?? 0,
    deletedIds: data?.map((r) => r.id) ?? [],
    deletedStorageObjects,
  })
}