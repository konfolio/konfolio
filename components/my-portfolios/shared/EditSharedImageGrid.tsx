"use client"

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import RecommendedIcon from "@/components/my-portfolios/RecommendedIcon"
import SlidersIcon from "@/components/icons/SlidersIcon"
import PencilIcon from "@/components/icons/PencilIcon"
import { X } from "lucide-react"
import EditImagePopover, { type ImageEdits } from "@/components/my-portfolios/EditImagePopover"
import { PortfolioImageLinkEditor, PortfolioImageText } from "@/components/my-portfolios/PortfolioImageControls"
import ReframedImage from "@/components/my-portfolios/ReframedImage"
import { normalizePortfolioImageUrl } from "@/lib/portfolioImageLinks"
import { parseEventLine } from "@/lib/previousVends"

type Cell = {
  id: string
  src?: string
  title?: string
  description?: string
  href?: string
  edits?: ImageEdits
}

type Props = {
  editable?: boolean
  backgroundIsDark?: boolean
  images?: Cell[]
  onChangeImages?: (images: Cell[]) => void
  previousVendsLabel?: string
  previousVends?: string[]
  onChangePreviousVends?: (vals: string[]) => void
  partnerPreviousVends?: string[]
  onChangePartnerPreviousVends?: (vals: string[]) => void
  slots?: readonly number[]
  variant?: "full" | "person"
}

const RECOMMENDED = [
  "Most Recent Work",
  "Most Recent Work",
  "Most Recent Work",
  "Most Recent Work",
  "Your Product",
  "Table Display or Product",
  "Your Product",
  "Table Display or Product",
] as const

// Mobile/tablet accordion: Partner 1 = left half of the laptop grid, Partner 2 = right half
export const SHARED_PERSON_SLOTS = [
  [0, 1, 4, 5],
  [2, 3, 6, 7],
] as const

// Labels by position within one person's column
const PERSON_RECOMMENDED = [
  "Most Recent Work",
  "Most Recent Work",
  "Your Product",
  "You & Table Display",
] as const

const DEFAULT_EDITS: ImageEdits = {
  rotate: 50,
  zoom: 0,
  brightness: 50,
  contrast: 50,
  saturation: 50,
  temperature: 50,
}

const MAX_VENDS = 4

// Stable default: an inline `[]` re-triggers sync effects every render
const EMPTY: string[] = []

function makeDefaultCells(): Cell[] {
  return Array.from({ length: 8 }).map((_, i) => ({
    id: String(i),
    src: "",
    title: "Title",
    description: "Short description",
    edits: { ...DEFAULT_EDITS },
  }))
}

// Laptop sizing: 4 columns × 2 rows of 274×345 cards with 15px gaps
const CARD_RATIO = (4 * 274) / (2 * 345) // grid width per px of grid height
const ROW_GAP = 15
const COL_GAPS = 45
const MAX_GRID_W = 1141
const MIN_GRID_W = 640
const MAX_CARD_STRETCH = 1.5

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

function editsToFilter(edits?: ImageEdits) {
  const e = edits ?? DEFAULT_EDITS
  const brightness = 0.5 + clamp(e.brightness, 0, 100) / 100
  const contrast = 0.5 + clamp(e.contrast, 0, 100) / 100
  const saturate = clamp(e.saturation, 0, 100) / 50
  const hueRotate = ((clamp(e.temperature, 0, 100) - 50) / 50) * 30
  const sepia = (Math.max(0, clamp(e.temperature, 0, 100) - 50) / 50) * 0.25
  return `brightness(${brightness}) contrast(${contrast}) saturate(${saturate}) sepia(${sepia}) hue-rotate(${hueRotate}deg)`
}

function arraysEqual(a: string[], b: string[]) {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

type VendTone = { primary: string; secondary: string; placeholder: string; icon: string; isDark: boolean }

/** One person's previous vends (laptop+); mobile shows them in the profile accordion */
function PreviousVendsBlock({
  label,
  values,
  editable,
  onChange,
  tone,
}: {
  label: string
  values: string[]
  editable: boolean
  onChange?: (vals: string[]) => void
  tone: VendTone
}) {
  const [local, setLocal] = useState<string[]>([])
  const [newVend, setNewVend] = useState("")
  const addInputRef = useRef<HTMLInputElement | null>(null)
  const [editingIdx, setEditingIdx] = useState<number | null>(null)
  const [editingValue, setEditingValue] = useState("")
  const editInputRef = useRef<HTMLInputElement | null>(null)
  const lastSyncedRef = useRef<string[]>([])

  // Escape cancels; this stops the blur that follows from saving anyway
  const skipBlurSaveRef = useRef(false)

  useEffect(() => {
    const next = values.map((s) => (s || "").trim()).filter(Boolean).slice(0, MAX_VENDS)
    if (arraysEqual(next, lastSyncedRef.current)) return
    lastSyncedRef.current = next
    setLocal(next)
    setEditingIdx(null)
    setEditingValue("")
  }, [values])

  useEffect(() => {
    if (!editable || editingIdx === null) return
    window.setTimeout(() => {
      editInputRef.current?.focus()
      editInputRef.current?.select()
    }, 0)
  }, [editingIdx, editable])

  const commit = (next: string[]) => {
    const normalized = next.map((s) => (s || "").trim()).filter(Boolean).slice(0, MAX_VENDS)
    setLocal(normalized)
    lastSyncedRef.current = normalized
    onChange?.(normalized)
  }

  const cancelEdit = () => {
    setEditingIdx(null)
    setEditingValue("")
  }

  const addVend = () => {
    const text = newVend.trim()
    if (!editable || !text || local.length >= MAX_VENDS) return
    commit([...local, text])
    setNewVend("")
    addInputRef.current?.focus()
  }

  const startEdit = (idx: number) => {
    if (!editable) return
    setEditingIdx(idx)
    setEditingValue((local[idx] ?? "").trim())
  }

  const saveEdit = () => {
    if (!editable || editingIdx === null) return
    const next = [...local]
    const text = editingValue.trim()
    if (text) next[editingIdx] = text
    else next.splice(editingIdx, 1)
    commit(next)
    cancelEdit()
  }

  const deleteVend = (idx: number) => {
    if (!editable) return
    commit(local.filter((_, i) => i !== idx))
    if (editingIdx === idx) cancelEdit()
  }

  const parsed = useMemo(() => local.map(parseEventLine), [local])

  // Keeps the other column in place when this person has none
  if (!editable && local.length === 0) return <div aria-hidden="true" />

    return (
    <div className="flex w-full flex-col items-center gap-[6px] px-2">
      <p className={`m-0 text-center font-inter text-[13px] font-normal leading-[16px] ${tone.secondary}`}>{label}</p>

      {/* Events and the add input share one row, separated by "|" */}
      <div className="flex flex-wrap items-center justify-center gap-x-[12px] gap-y-[4px]">
        {parsed.map((ev, i) => {
          const isEditing = editable && editingIdx === i
          return (
            <div key={`${ev.title}-${ev.year ?? ""}-${i}`} className="group flex items-center gap-[12px]">
              {i !== 0 ? (
                <span aria-hidden="true" className={`font-inter text-[16px] leading-[19px] ${tone.secondary}`}>|</span>
              ) : null}

              {isEditing ? (
                <input
                  ref={editInputRef}
                  value={editingValue}
                  onChange={(e) => setEditingValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      saveEdit()
                    }
                    if (e.key === "Escape") {
                      e.preventDefault()
                      skipBlurSaveRef.current = true
                      cancelEdit()
                    }
                  }}
                  onBlur={() => {
                    if (skipBlurSaveRef.current) {
                      skipBlurSaveRef.current = false
                      return
                    }
                    saveEdit()
                  }}
                  aria-label="Edit previous vend"
                  className={`w-[240px] bg-transparent text-center font-inter text-[16px] leading-[19px] outline-none ${tone.primary}`}
                />
              ) : (
                <span className="relative flex items-baseline">
                  {editable ? (
                    <button
                      type="button"
                      onClick={() => startEdit(i)}
                      className="flex cursor-text items-baseline gap-[6px]"
                      aria-label={`Edit previous vend: ${ev.title}`}
                    >
                      <span className={`font-inter text-[16px] leading-[19px] ${tone.primary}`}>{ev.title}</span>
                      {ev.year ? (
                        <span className={`font-inter text-[12px] italic leading-[140%] ${tone.secondary}`}>{ev.year}</span>
                      ) : null}
                    </button>
                  ) : (
                    <span className="flex items-baseline gap-[6px]">
                      <span className={`font-inter text-[16px] leading-[19px] ${tone.primary}`}>{ev.title}</span>
                      {ev.year ? (
                        <span className={`font-inter text-[12px] italic leading-[140%] ${tone.secondary}`}>{ev.year}</span>
                      ) : null}
                    </span>
                  )}

                  {/* Hover controls float above the event, so they don't add space */}
                  {editable ? (
                    <span className="pointer-events-none absolute bottom-full left-1/2 z-10 flex -translate-x-1/2 items-center gap-[6px] pb-[4px] opacity-0 transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          startEdit(i)
                        }}
                        aria-label="Edit previous vend"
                        className={`flex h-[16px] w-[16px] cursor-pointer items-center justify-center ${tone.icon}`}
                      >
                        <PencilIcon className="h-[16px] w-[16px]" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          deleteVend(i)
                        }}
                        aria-label="Delete previous vend"
                        className={`flex h-[16px] w-[16px] cursor-pointer items-center justify-center rounded-full ${tone.isDark ? "bg-white/40 text-black" : "bg-black/40 text-white"}`}
                      >
                        <X className="h-[14px] w-[14px]" />
                      </button>
                    </span>
                  ) : null}
                </span>
              )}
            </div>
          )
        })}

        {/* Add input: last item on the same row */}
        {editable && local.length < MAX_VENDS ? (
          <div className="flex items-center gap-[12px]">
            {local.length > 0 ? (
              <span aria-hidden="true" className={`font-inter text-[16px] leading-[19px] ${tone.secondary}`}>|</span>
            ) : null}
            <input
              ref={addInputRef}
              value={newVend}
              onChange={(e) => setNewVend(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return
                e.preventDefault()
                addVend()
              }}
              aria-label="Add previous vend"
              placeholder="Event 2025"
              // Grows with the text; starts just wide enough for the placeholder
              style={{ width: `${Math.max(newVend.length, 10) + 1}ch` }}
              className={`bg-transparent text-center font-inter text-[16px] leading-[19px] outline-none ${tone.secondary} ${tone.placeholder}`}
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default function EditSharedImageGrid({
  editable = true,
  backgroundIsDark = false,
  images,
  onChangeImages,
  previousVendsLabel = "Previous Vends",
  previousVends = EMPTY,
  onChangePreviousVends,
  partnerPreviousVends = EMPTY,
  onChangePartnerPreviousVends,
  slots,
  variant = "full",
}: Props) {
  const isPerson = variant === "person"
  /* ---------- cells ---------- */
  const [cells, setCells] = useState<Cell[]>(() => {
    const incoming = images?.slice(0, 8)
    return incoming && incoming.length > 0 ? incoming.concat(makeDefaultCells()).slice(0, 8) : makeDefaultCells()
  })

  const syncingFromPropsRef = useRef(false)

  useEffect(() => {
    if (!images) return
    syncingFromPropsRef.current = true
    const incoming = images.slice(0, 8)
    const next = incoming.length > 0 ? incoming.concat(makeDefaultCells()).slice(0, 8) : makeDefaultCells()
    setCells(
      next.map((c, i) => ({
        id: c.id ?? String(i),
        src: c.src ?? "",
        title: c.title ?? "Title",
        description: c.description ?? "Short description",
        href: c.href,
        edits: c.edits ?? { ...DEFAULT_EDITS },
      })),
    )
  }, [images])

  const inputsRef = useRef<(HTMLInputElement | null)[]>([])
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)
  const [openEditorIdx, setOpenEditorIdx] = useState<number | null>(null)

  const pendingEmitRef = useRef<Cell[] | null>(null)

  const updateCells = (updater: (prev: Cell[]) => Cell[]) => {
    setCells((prev) => {
      const next = updater(prev)
      pendingEmitRef.current = next
      return next
    })
  }

  useEffect(() => {
    if (syncingFromPropsRef.current) {
      syncingFromPropsRef.current = false
      pendingEmitRef.current = null
      return
    }
    const pending = pendingEmitRef.current
    if (pending && pending === cells) {
      onChangeImages?.(pending)
      pendingEmitRef.current = null
    }
  }, [cells, onChangeImages])

  useEffect(() => {
    if (!editable) setOpenEditorIdx(null)
  }, [editable])

  const objectUrls = useRef<string[]>([])
  useEffect(() => {
    const urls = objectUrls.current
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [])

  const patchCell = (idx: number, patch: Partial<Cell>) =>
    updateCells((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)))

  const setImageFromFile = (idx: number, file: File) => {
    if (!editable || !file.type.startsWith("image/")) return
    const url = URL.createObjectURL(file)
    objectUrls.current.push(url)
    updateCells((prev) => {
      const next = [...prev]
      const existing = next[idx] ?? { id: String(idx) }
      next[idx] = {
        ...existing,
        src: url,
        title: existing.title ?? "Title",
        description: existing.description ?? "Short description",
        edits: existing.edits ?? { ...DEFAULT_EDITS },
      }
      return next
    })
  }

  const dragHandlers = (idx: number) =>
    editable
      ? {
        onDragOver: (e: React.DragEvent) => {
          e.preventDefault()
          e.stopPropagation()
          setDragOverIdx(idx)
        },
        onDragLeave: (e: React.DragEvent) => {
          e.preventDefault()
          e.stopPropagation()
          setDragOverIdx((cur) => (cur === idx ? null : cur))
        },
        onDrop: (e: React.DragEvent) => {
          e.preventDefault()
          e.stopPropagation()
          setDragOverIdx(null)
          const file = e.dataTransfer.files?.[0]
          if (file) setImageFromFile(idx, file)
        },
      }
      : {}

  /* ---------- fit the grid to the window height (laptop+) ---------- */
  const sectionRef = useRef<HTMLElement>(null)
  const vendsRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<{ width: number; cardHeight: number | null } | null>(null)

  useLayoutEffect(() => {
    if (isPerson) return
    const section = sectionRef.current
    if (!section) return
    const laptop = window.matchMedia("(min-width: 1024px)")

    const measure = () => {
      if (!laptop.matches) {
        setFit(null)
        return
      }
      // Space left below the header, minus padding and the previous vends row
      const top = section.getBoundingClientRect().top + window.scrollY
      const styles = getComputedStyle(section)
      const padY = parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom)
      const vendsH = vendsRef.current?.offsetHeight ?? 0
      const gridH = window.innerHeight - top - padY - vendsH

      const naturalWidth = (gridH - ROW_GAP) * CARD_RATIO + COL_GAPS
      const width = Math.floor(clamp(naturalWidth, MIN_GRID_W, MAX_GRID_W))

      // Already at full width: stretch the cards taller to use the leftover height
      let cardHeight: number | null = null
      if (naturalWidth > MAX_GRID_W) {
        const cardW = (MAX_GRID_W - COL_GAPS) / 4
        cardHeight = Math.floor(Math.min((gridH - ROW_GAP) / 2, cardW * MAX_CARD_STRETCH))
      }

      setFit((cur) => (cur && cur.width === width && cur.cardHeight === cardHeight ? cur : { width, cardHeight }))
    }

    measure()
    // Re-measure when the window or anything on the page (like the header) changes size
    const observer = new ResizeObserver(measure)
    observer.observe(document.body)
    window.addEventListener("resize", measure)
    laptop.addEventListener("change", measure)

    return () => {
      observer.disconnect()
      window.removeEventListener("resize", measure)
      laptop.removeEventListener("change", measure)
    }
  }, [isPerson])

  const fitStyle: React.CSSProperties | undefined = fit ? { maxWidth: fit.width } : undefined
  const cardStyle: React.CSSProperties | undefined =
    !isPerson && fit?.cardHeight ? { height: fit.cardHeight } : undefined

  const showPrevVendsSection = editable || previousVends.length > 0 || partnerPreviousVends.length > 0

  /* ---------- styles ---------- */
 const cardShellClass =
  backgroundIsDark || isPerson
    ? "border-0 bg-[rgba(165,165,165,0.068)] backdrop-blur-[7.58px]"
    : "border-0 sm:border sm:border-white bg-[rgba(165,165,165,0.068)] backdrop-blur-[7.58px]"

const cardShellStyle: React.CSSProperties | undefined = isPerson
  ? undefined // stacked edge-to-edge: no shadow bleeding between cards
  : backgroundIsDark
    ? { boxShadow: "2px 4px 25px rgba(0,0,0,0.12)" }
    : {
        boxShadow:
          "2px 4px 25px rgba(165,165,165,0.1), inset 2.14645px 2.00046px 9.24px rgba(165,165,165,0.126), inset 1.21725px 1.13446px 4.62px rgba(165,165,165,0.126), inset 0 0 0 1px rgba(255,255,255,0.9)",
      }

  const gradientStyle: React.CSSProperties = {
    background: backgroundIsDark
      ? "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.76) 70%, #000000 100%)"
      : "linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.9) 70%, #FFFFFF 100%)",
  }

  const secondaryTextClass = backgroundIsDark ? "text-white/40" : "text-black/40"
  const secondaryPlaceholderClass = backgroundIsDark ? "placeholder:text-white/40" : "placeholder:text-black/40"
  const primaryTextClass = backgroundIsDark ? "text-white" : "text-[#262626]"
  const iconColorClass = backgroundIsDark ? "text-white" : "text-black"

  const vendTone: VendTone = {
    primary: primaryTextClass,
    secondary: secondaryTextClass,
    placeholder: secondaryPlaceholderClass,
    icon: iconColorClass,
    isDark: backgroundIsDark,
  }

  return (
    <section
      ref={sectionRef}
      className={isPerson ? "flex w-full flex-col" : "mx-auto flex w-full flex-col items-center lg:pt-5"}
    >
      <div className={isPerson ? "w-full px-[4px]" : "w-full sm:px-5 lg:px-6 min-[1190px]:px-0"}>
        <div
          className={
            isPerson
              ? "grid w-full grid-cols-1 gap-0"
              : "mx-auto grid w-full max-w-[1141px] grid-cols-1 gap-0 sm:grid-cols-2 sm:gap-[15px] lg:grid-cols-4"
          }
          style={isPerson ? undefined : fitStyle}
        >
          {(slots ?? cells.map((_, i) => i)).map((idx, pos) => {
            const cell = cells[idx]
            if (!cell) return null

            const hasImage = Boolean(cell.src)
            const isEditorOpen = openEditorIdx === idx
            // Single column: always open leftward. Grid: right-hand column opens leftward
            const placement: "right" | "left" = isPerson || pos % 2 === 1 ? "left" : "right"
            const imageHref = normalizePortfolioImageUrl(cell.href ?? "")
            const recommended = (isPerson ? PERSON_RECOMMENDED[pos] : RECOMMENDED[idx]) ?? "Image"
            const radius = isPerson ? "rounded-none" : "rounded-none sm:rounded-[15px]"

            return (
              <div
                key={cell.id ?? String(idx)}
                style={cardStyle}
                className={`group relative aspect-[274/345] w-full overflow-visible ${radius} transition focus-within:z-[200] ${isEditorOpen ? "z-[200]" : "z-0"}`}
                {...dragHandlers(idx)}
              >
                {editable ? (
                  <input
                    ref={(el) => {
                      inputsRef.current[idx] = el
                    }}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) setImageFromFile(idx, file)
                      e.target.value = ""
                    }}
                  />
                ) : null}

                <div
                  className={`relative h-full w-full overflow-hidden ${radius} ${cardShellClass}`}
                  style={cardShellStyle}
                >
                  {editable ? (
                    <button
                      type="button"
                      className="absolute inset-0 z-0 cursor-pointer bg-transparent"
                      aria-label={`Upload image ${idx + 1}`}
                      onClick={() => {
                        if (!isEditorOpen) inputsRef.current[idx]?.click()
                      }}
                    />
                  ) : null}

                  {!editable && hasImage && imageHref ? (
                    <a
                      href={imageHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${cell.title || `image ${idx + 1}`} (opens in new tab)`}
                      className="absolute inset-0 z-[2] focus-visible:outline-2 focus-visible:outline-offset-[-4px]"
                    />
                  ) : null}

                  {hasImage ? (
                    <ReframedImage
                      src={cell.src!}
                      alt={cell.title || ""}
                      edits={cell.edits ?? DEFAULT_EDITS}
                      filter={editsToFilter(cell.edits)}
                    />
                  ) : null}

                  {/* Placeholder hint: edit mode only (published shows a plain card) */}
                  {!hasImage && editable ? (
                    <div className="pointer-events-none absolute inset-0 z-[1] flex flex-col items-center justify-center gap-[5px]">
                      <div className="flex h-[52px] w-[52px] items-center justify-center text-[#A5A5A5] [&_path]:stroke-[#A5A5A5]">
                        <RecommendedIcon label={recommended} />
                      </div>
                      <div className="flex flex-col items-center gap-[7px]">
                        <p className={`m-0 text-center font-roboto text-[12px] leading-[14px] ${secondaryTextClass}`}>Recommended:</p>
                        <p className={`m-0 text-center font-roboto text-[17px] leading-[20px] ${secondaryTextClass}`}>
                          {recommended}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {/* Title overlay: always on mobile/tablet, hover/focus on laptop */}
                  <div
                    className={`pointer-events-none absolute bottom-0 left-0 right-0 z-[2] flex h-[70px] flex-col items-start justify-end px-[15px] pb-[10px] pt-[12px] opacity-100 transition-opacity group-focus-within:opacity-100 ${isPerson ? "" : "lg:opacity-0 lg:group-hover:opacity-100"}`}
                    style={gradientStyle}
                  >
                    <PortfolioImageText
                      value={cell.title ?? "Title"}
                      placeholder="Title"
                      label={`image ${idx + 1} title`}
                      editable={editable}
                      onChange={(title) => patchCell(idx, { title })}
                      className={`m-0 w-full font-inter text-[17px] font-normal leading-[140%] ${primaryTextClass}`}
                    />
                    <PortfolioImageText
                      value={cell.description ?? "Short description"}
                      placeholder="Short description"
                      label={`image ${idx + 1} description`}
                      editable={editable}
                      onChange={(description) => patchCell(idx, { description })}
                      className={`m-0 w-full font-inter text-[15px] font-normal leading-[140%] ${primaryTextClass}`}
                    />
                  </div>

                  {editable && dragOverIdx === idx ? (
                    <div className="pointer-events-none absolute inset-0 z-[4] bg-white/20" />
                  ) : null}
                </div>

                {editable && hasImage ? (
                  <PortfolioImageLinkEditor
                    href={cell.href}
                    label={cell.title || `image ${idx + 1}`}
                    onChange={(href) => patchCell(idx, { href })}
                  />
                ) : null}

                {editable ? (
                  <>
                    {/* Always visible on touch sizes, hover/focus on laptop */}
                    <button
                      type="button"
                      aria-label={`Image ${idx + 1} settings`}
                      aria-expanded={isEditorOpen}
                      className="absolute right-[10px] top-[10px] z-[10] flex h-[24px] w-[24px] cursor-pointer items-center justify-center lg:hidden lg:group-focus-within:flex lg:group-hover:flex"
                      onClick={(e) => {
                        e.stopPropagation()
                        setOpenEditorIdx((cur) => (cur === idx ? null : idx))
                      }}
                    >
                      <SlidersIcon className={`${iconColorClass} [&_path]:stroke-current`} />
                    </button>

                    {isEditorOpen ? (
                      <EditImagePopover
                        title={`Recommended - ${recommended}`}
                        imageSrc={cell.src}
                        onClose={() => setOpenEditorIdx(null)}
                        placement={placement}
                        variant="shared"
                        titleText={cell.title ?? "Title"}
                        descriptionText={cell.description ?? "Short description"}
                        edits={cell.edits ?? { ...DEFAULT_EDITS }}
                        onChangeMeta={({ title, description }) => patchCell(idx, { title, description })}
                        onChangeEdits={(edits) => patchCell(idx, { edits })}
                      />
                    ) : null}
                  </>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>

      {/* Previous vends: laptop+, one column per person (mobile shows them in each profile) */}
      {!isPerson && showPrevVendsSection ? (
        <div ref={vendsRef} className="hidden w-full py-[15px] lg:block lg:px-6 min-[1190px]:px-0">
          <div className="mx-auto grid w-full max-w-[1141px] grid-cols-2 gap-[15px]" style={fitStyle}>
            <PreviousVendsBlock
              label={previousVendsLabel}
              values={previousVends}
              editable={editable}
              onChange={onChangePreviousVends}
              tone={vendTone}
            />
            <PreviousVendsBlock
              label={previousVendsLabel}
              values={partnerPreviousVends}
              editable={editable}
              onChange={onChangePartnerPreviousVends}
              tone={vendTone}
            />
          </div>
        </div>
      ) : null}
    </section>
  )
}