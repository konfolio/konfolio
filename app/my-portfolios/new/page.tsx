// app/my-portfolios/new/page.tsx
"use client"

import { Suspense, useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"

import Navbar from "@/components/Navbar"
import CreateKonfolioCard from "@/components/my-portfolios/CreateKonfolioCard"

import { useOnboardingDraft } from "@/stores/onboardingDraft"
import { useKonfolioDraftStore } from "@/stores/konfolioDraftStore"
import { createDraftFromProfile } from "@/components/my-portfolios/editor/adapters/fromProfile"
import { fromOnboardingToSquareDraft } from "@/components/my-portfolios/editor/adapters/fromOnboarding"

type TemplateType = "square" | "portrait" | "shared"

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now())
}

function parseTemplateParam(v: string | null): TemplateType | null {
  if (!v) return null
  if (v === "square" || v === "portrait") return v
  return null
}

function hasMeaningfulOnboarding(o: any) {
  return (
    !!String(o.businessName ?? "").trim() ||
    !!String(o.preferredName ?? "").trim() ||
    !!String(o.firstName ?? "").trim() ||
    !!String(o.lastName ?? "").trim() ||
    !!String(o.location ?? "").trim() ||
    (o.merchTags?.length ?? 0) > 0 ||
    (o.prevVends?.length ?? 0) > 0 ||
    (o.activeLinkKeys?.length ?? 0) > 0 ||
    !!String(o.profilePreviewUrl ?? "").trim() ||
    !!String(o.email ?? "").trim()
  )
}

function NewKonfolioInner() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const hasOnboardingHydrated = useOnboardingDraft((s) => s.hasHydrated)
  const forceOnboardingHydrate = useOnboardingDraft((s) => s.forceHydrate)

  const hasKonfolioHydrated = useKonfolioDraftStore((s) => s.hasHydrated)
  const forceKonfolioHydrate = useKonfolioDraftStore((s) => s.forceHydrate)

  const setDraft = useKonfolioDraftStore((s) => s.setDraft)

  const [ready, setReady] = useState(false)

  const templateFromQuery = useMemo(() => parseTemplateParam(searchParams.get("template")), [searchParams])
  const didAutoCreateRef = useRef(false)

  useEffect(() => {
    let alive = true

    const run = async () => {
      if (!hasOnboardingHydrated) {
        try {
          await forceOnboardingHydrate()
        } catch {}
      }

      if (!hasKonfolioHydrated) {
        try {
          await forceKonfolioHydrate()
        } catch {}
      }

      if (!alive) return
      setReady(true)
    }

    run()

    const t = window.setTimeout(() => {
      if (!alive) return
      setReady(true)
    }, 500)

    return () => {
      alive = false
      window.clearTimeout(t)
    }
  }, [hasOnboardingHydrated, forceOnboardingHydrate, hasKonfolioHydrated, forceKonfolioHydrate])

  const createAndGo = (template: TemplateType, source: "query" | "click") => {
    const id = makeId()

    if (template === "square") {
      const o = useOnboardingDraft.getState()

      console.log("[NEW] createAndGo", { source, template, hasOnboardingHydrated, onboardingSnapshot: o })

      const useOnboarding = hasMeaningfulOnboarding(o)

      console.log("[NEW] hasMeaningfulOnboarding?", useOnboarding)

      const draft = useOnboarding
        ? fromOnboardingToSquareDraft({
            id,
            onboarding: {
              firstName: o.firstName,
              lastName: o.lastName,
              preferredName: o.preferredName,
              businessName: o.businessName,
              location: o.location,
              prevVends: o.prevVends,
              merchTags: o.merchTags,
              activeLinkKeys: o.activeLinkKeys as any,
              links: o.links as any,
              profilePreviewUrl: o.profilePreviewUrl || null,
              email: (o as any).email ?? null,
            },
          })
        : createDraftFromProfile({ id, template: "square" })

      console.log("[NEW] draft built:", {
        debugSource: useOnboarding ? "fromOnboardingToSquareDraft" : "createDraftFromProfile",
        businessName: draft.businessName,
        displayName: draft.displayName,
        locationText: draft.locationText,
        email: draft.email,
        merchTagsCount: draft.merchTags.length,
        prevVendsCount: draft.previousVends.length,
        activeLinksCount: draft.links.activeKeys.length,
        profileImageUrl: draft.profileImageUrl,
      })

      setDraft(id, draft)
      router.push(`/my-portfolios/${id}/edit`)
      return
    }

    const draft = createDraftFromProfile({ id, template: "portrait" })
    setDraft(id, draft)
    router.push(`/my-portfolios/${id}/edit`)
  }

  useEffect(() => {
    if (!ready) return
    if (!templateFromQuery) return
    if (didAutoCreateRef.current) return

    didAutoCreateRef.current = true
    createAndGo(templateFromQuery, "query")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, templateFromQuery])

  if (!ready) {
    return (
      <>
        <Navbar />
        <main className="min-h-[calc(100vh-61px)] flex items-center justify-center">
          <p className="font-inter text-[14px] text-[#A5A5A5]">Loading…</p>
        </main>
      </>
    )
  }

  if (templateFromQuery) return null

  return (
    <>
      <Navbar />
      <main className="min-h-[calc(100vh-61px)] flex justify-center pt-[60px] pb-[80px]">
        <CreateKonfolioCard title="Create your first Konfolio" />
      </main>
    </>
  )
}

export default function NewKonfolioPage() {
  return (
    <Suspense
      fallback={
        <>
          <Navbar />
          <main className="min-h-[calc(100vh-61px)] flex items-center justify-center">
            <p className="font-inter text-[14px] text-[#A5A5A5]">Loading…</p>
          </main>
        </>
      }
    >
      <NewKonfolioInner />
    </Suspense>
  )
}