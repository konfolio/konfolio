// app/my-portfolios/[konfolioId]/preview/page.tsx
"use client"

import { use, useEffect } from "react"
import { useKonfolioDraftStore } from "@/stores/konfolioDraftStore"

import SquareEditor from "@/components/my-portfolios/editor/SquareEditor"
import PortraitEditor from "@/components/my-portfolios/editor/PortraitEditor"
import SharedEditor from "@/components/my-portfolios/editor/SharedEditor"
import KonfolioEditorShell from "@/components/my-portfolios/editor/KonfolioEditorShell"

export default function Page({
  params,
}: {
  params: Promise<{ konfolioId: string }>
}) {
  const { konfolioId } = use(params)

  const hasHydrated = useKonfolioDraftStore((s) => s.hasHydrated)
  const forceHydrate = useKonfolioDraftStore((s) => s.forceHydrate)
  const draft = useKonfolioDraftStore((s) => s.draftsById[konfolioId])

  useEffect(() => {
    if (hasHydrated) return
    void forceHydrate()
  }, [hasHydrated, forceHydrate])

  // Light placeholder instead of an empty (black in dark mode) page
  if (!hasHydrated) return <main className="min-h-screen w-full bg-[#F7F7F7]" />

  // Not saved in this browser: load the saved version from the server
  if (!draft) return <KonfolioEditorShell konfolioId={konfolioId} mode="preview" />

  if (draft.template === "square") {
    return <SquareEditor draftId={konfolioId} readOnly />
  }

  if (draft.template === "shared") {
    return <SharedEditor draftId={konfolioId} readOnly />
  }

  if (draft.template === "portrait") {
    return <PortraitEditor draftId={konfolioId} readOnly />
  }

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-[#F7F7F7]">
      <p className="text-[14px] text-[#A5A5A5]">This portfolio can't be previewed.</p>
    </main>
  )
}