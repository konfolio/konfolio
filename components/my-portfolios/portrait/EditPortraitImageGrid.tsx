// components/my-portfolios/portrait/EditPortraitImageGrid.tsx
"use client"

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react"
import RecommendedIcon from "@/components/my-portfolios/RecommendedIcon"
import SlidersIcon from "@/components/icons/SlidersIcon"
import PencilIcon from "@/components/icons/PencilIcon"
import { X } from "lucide-react"
import EditImagePopover, { type ImageEdits } from "@/components/my-portfolios/EditImagePopover"
import { cleanImageText, PortfolioImageLinkEditor, PortfolioImageText } from "@/components/my-portfolios/PortfolioImageControls"
import { normalizePortfolioImageUrl } from "@/lib/portfolioImageLinks"
import ReframedImage from "@/components/my-portfolios/ReframedImage"
import { WhiteBalanceFilter } from "@/lib/whiteBalance"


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

  keepCardRatio?: boolean
}

const RECOMMENDED = [
  "Most Recent Work",
  "Most Recent Work",
  "Most Recent Work",
  "Most Recent Work",
  "Your Product",
  "Your Product",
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

// Laptop sizing (851px+): 4 columns × 2 rows of 274×345 cards with 10px gaps
const FIT_QUERY = "(min-width: 851px)"
const CARD_RATIO = (4 * 274) / (2 * 345) // grid width per px of grid height
const ROW_GAP = 12
const COL_GAPS = 36 // 3 gaps between 4 columns
const MAX_GRID_W = 1182
const MIN_GRID_W = 600
const MAX_CARD_STRETCH = 1.5

function makeDefaultCells(): Cell[] {
  return Array.from({ length: 8 }).map((_, i) => ({
    id: String(i),
    src: "",
    title: "Title",
    description: "Short description",
    edits: { ...DEFAULT_EDITS },
  }))
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

function editsToImgStyle(edits: ImageEdits | undefined, wbId: string): React.CSSProperties {
  const e = edits ?? DEFAULT_EDITS

  const rotateDeg = ((clamp(e.rotate, 0, 100) - 50) / 50) * 180
  const zoomScale = 1 + (clamp(e.zoom, 0, 100) / 100) * 1.0
  const brightnessVal = 0.5 + (clamp(e.brightness, 0, 100) / 100) * 1.0
  const contrastVal = 0.5 + (clamp(e.contrast, 0, 100) / 100) * 1.0
  const saturateVal = clamp(e.saturation, 0, 100) / 50

  return {
    transformOrigin: "center",
    transform: `scale(${zoomScale}) rotate(${rotateDeg}deg)`,
    // White balance first, then tone (same order as EditImagePopover)
    filter: `url(#${wbId}) brightness(${brightnessVal}) contrast(${contrastVal}) saturate(${saturateVal})`,
    willChange: "transform, filter",
  }
}

function parseEventLine(line: string): { title: string; year?: string } {
  const trimmed = (line || "").trim()
  if (!trimmed) return { title: "" }

  const m = trimmed.match(/^(.*?)(?:\s*\(?(\d{4})\)?)\s*$/)
  if (!m) return { title: trimmed }

  const maybeTitle = (m[1] ?? "").trim()
  const maybeYear = m[2]

  if (maybeYear && maybeTitle.length > 0) return { title: maybeTitle, year: maybeYear }
  return { title: trimmed }
}

function arraysEqual(a: string[], b: string[]) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

export default function EditPortraitImageGrid({
  editable = true,
  backgroundIsDark = false,
  images,
  onChangeImages,
  previousVendsLabel = "Previous Vends",
  previousVends = [],
  onChangePreviousVends,
  keepCardRatio = false,
}: Props) {
  const [cells, setCells] = useState<Cell[]>(() => {
    const incoming = images?.slice(0, 8)
    return incoming && incoming.length > 0
      ? incoming.concat(makeDefaultCells()).slice(0, 8)
      : makeDefaultCells()
  })

  const gridId = useId().replace(/[^a-zA-Z0-9_-]/g, "")
  const syncingFromPropsRef = useRef(false)

  useEffect(() => {
    if (!images) return
    syncingFromPropsRef.current = true

    const incoming = images.slice(0, 8)
    const next =
      incoming.length > 0
        ? incoming.concat(makeDefaultCells()).slice(0, 8)
        : makeDefaultCells()

    const normalized = next.map((c, i) => ({
      id: c.id ?? String(i),
      src: c.src ?? "",
      title: c.title ?? "Title",
      description: c.description ?? "Short description",
      href: c.href,
      edits: c.edits ?? { ...DEFAULT_EDITS },
    }))

    setCells(normalized)
  }, [images])

  const inputsRef = useRef<(HTMLInputElement | null)[]>([])
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)
  const [openEditorIdx, setOpenEditorIdx] = useState<number | null>(null)

  const [localPrevVends, setLocalPrevVends] = useState<string[]>([])
  const [newVend, setNewVend] = useState("")
  const addInputRef = useRef<HTMLInputElement | null>(null)

  const [editingIdx, setEditingIdx] = useState<number | null>(null)
  const [editingValue, setEditingValue] = useState("")
  const editInputRef = useRef<HTMLInputElement | null>(null)

  // Escape cancels; this stops the blur that follows from saving anyway
  const skipBlurSaveRef = useRef(false)

  const lastSyncedPrevRef = useRef<string[]>([])

  useEffect(() => {
    const nextLocal = (previousVends ?? [])
      .map((s) => (s || "").trim())
      .filter(Boolean)
      .slice(0, 4)

    if (arraysEqual(nextLocal, lastSyncedPrevRef.current)) return
    lastSyncedPrevRef.current = nextLocal

    setLocalPrevVends(nextLocal)
    setEditingIdx(null)
    setEditingValue("")
  }, [previousVends])

  useEffect(() => {
    if (!editable) return
    if (editingIdx === null) return
    window.setTimeout(() => {
      editInputRef.current?.focus()
      editInputRef.current?.select()
    }, 0)
  }, [editingIdx, editable])

  const hasAnyEvents = localPrevVends.length > 0
  const vendPlaceholder = hasAnyEvents ? "Add Event 2026" : "Vended Event 2026"

  const emitPrevVends = (next: string[]) => {
    const normalized = next.map((s) => (s || "").trim()).filter(Boolean).slice(0, 4)
    onChangePreviousVends?.(normalized)
    lastSyncedPrevRef.current = normalized
  }

  const addVend = (raw: string) => {
    if (!editable) return
    const text = (raw || "").trim()
    if (!text) return
    if (localPrevVends.length >= 4) return

    const next = [...localPrevVends, text].slice(0, 4)
    setLocalPrevVends(next)
    emitPrevVends(next)

    setNewVend("")
    addInputRef.current?.focus()
  }

  const startEditVend = (idx: number) => {
    if (!editable) return
    const cur = (localPrevVends[idx] ?? "").trim()
    setEditingIdx(idx)
    setEditingValue(cur)
  }

  const saveEditVend = () => {
    if (!editable) return
    if (editingIdx === null) return
    const nextText = (editingValue || "").trim()

    const next = [...localPrevVends]
    if (!nextText) next.splice(editingIdx, 1)
    else next[editingIdx] = nextText

    const normalized = next.slice(0, 4)
    setLocalPrevVends(normalized)
    emitPrevVends(normalized)

    setEditingIdx(null)
    setEditingValue("")
  }

  const cancelEditVend = () => {
    if (!editable) return
    setEditingIdx(null)
    setEditingValue("")
  }

  const deleteVend = (idx: number) => {
    if (!editable) return
    const next = [...localPrevVends]
    next.splice(idx, 1)

    const normalized = next.slice(0, 4)
    setLocalPrevVends(normalized)
    emitPrevVends(normalized)

    if (editingIdx === idx) cancelEditVend()
  }

  const parsedPrevVends = useMemo(() => localPrevVends.map(parseEventLine), [localPrevVends])

  const objectUrls = useRef<string[]>([])

  useEffect(() => {
    return () => {
      objectUrls.current.forEach((u) => URL.revokeObjectURL(u))
      objectUrls.current = []
    }
  }, [])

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
    if (!pending) return

    if (pending === cells) {
      onChangeImages?.(pending)
      pendingEmitRef.current = null
    }
  }, [cells, onChangeImages])

  useEffect(() => {
    if (editable) return
    setOpenEditorIdx(null)
  }, [editable])

  const openFilePicker = (idx: number) => {
    if (!editable) return
    inputsRef.current[idx]?.click()
  }

  const setImageFromFile = (idx: number, file: File) => {
    if (!editable) return
    if (!file.type.startsWith("image/")) return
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

  const onInputChange = (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    if (!editable) return
    const file = e.target.files?.[0]
    if (!file) return
    setImageFromFile(idx, file)
    e.target.value = ""
  }

  const onDragOver = (idx: number, e: React.DragEvent) => {
    if (!editable) return
    e.preventDefault()
    e.stopPropagation()
    setDragOverIdx(idx)
  }

  const onDragLeave = (idx: number, e: React.DragEvent) => {
    if (!editable) return
    e.preventDefault()
    e.stopPropagation()
    setDragOverIdx((cur) => (cur === idx ? null : cur))
  }

  const onDrop = (idx: number, e: React.DragEvent) => {
    if (!editable) return
    e.preventDefault()
    e.stopPropagation()
    setDragOverIdx(null)
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    setImageFromFile(idx, file)
  }

  const showPrevVendsSection = editable || localPrevVends.length > 0

  /* ---------- fit the grid to the window height (851px+) ---------- */
  const sectionRef = useRef<HTMLElement>(null)
  const vendsRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<{ width: number; cardHeight: number | null } | null>(null)

  useLayoutEffect(() => {
    const section = sectionRef.current
    if (!section) return
    const laptop = window.matchMedia(FIT_QUERY)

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

      // Read the real gaps from the grid, so the math always matches the CSS
      const gridStyles = gridRef.current ? getComputedStyle(gridRef.current) : null
      const rowGap = parseFloat(gridStyles?.rowGap ?? "") || ROW_GAP
      const colGaps = (parseFloat(gridStyles?.columnGap ?? "") || COL_GAPS / 3) * 3

      const naturalWidth = (gridH - rowGap) * CARD_RATIO + colGaps
      const width = Math.floor(clamp(naturalWidth, MIN_GRID_W, MAX_GRID_W))

      // Already at full width: stretch the cards taller to use the leftover height
      let cardHeight: number | null = null
      if (!keepCardRatio && naturalWidth > MAX_GRID_W) {
        const cardW = (MAX_GRID_W - colGaps) / 4
        // floor, not round, so rounding can never add a pixel of scroll
        cardHeight = Math.floor(Math.min((gridH - rowGap) / 2, cardW * MAX_CARD_STRETCH))
      }

      setFit((cur) => (cur && cur.width === width && cur.cardHeight === cardHeight ? cur : { width, cardHeight }))
    }

    measure()
    // Re-measure when anything above the grid (like the header) changes size
    const observer = new ResizeObserver(measure)
    for (let el = section.parentElement; el; el = el.parentElement) observer.observe(el)
    document.fonts?.ready.then(measure)
    window.addEventListener("load", measure)
    window.addEventListener("resize", measure)
    laptop.addEventListener("change", measure)

    return () => {
      observer.disconnect()
      window.removeEventListener("load", measure)
      window.removeEventListener("resize", measure)
      laptop.removeEventListener("change", measure)
    }
  }, [keepCardRatio])

  const fitStyle: React.CSSProperties | undefined = fit ? { maxWidth: fit.width } : undefined
  const cardStyle: React.CSSProperties | undefined = fit?.cardHeight ? { height: fit.cardHeight } : undefined

  const cardShellClass = backgroundIsDark
    ? "border-0 bg-[rgba(165,165,165,0.068)] backdrop-blur-[7.58px]"
    : "border-0 min-[851px]:border min-[851px]:border-white bg-[rgba(165,165,165,0.068)] backdrop-blur-[7.58px]"

  const cardShellStyle: React.CSSProperties = backgroundIsDark
    ? {
      boxShadow: "2px 4px 25px rgba(0,0,0,0.12)",
    }
    : {
      boxShadow:
        "2px 4px 25px rgba(165,165,165,0.1), inset 2.14645px 2.00046px 9.24px rgba(165,165,165,0.126), inset 1.21725px 1.13446px 4.62px rgba(165,165,165,0.126), inset 0 0 0 1px rgba(255,255,255,0.9)",
    }

  const gradientStyle: React.CSSProperties = backgroundIsDark
    ? {
      background:
        "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.65) 35%, rgba(0,0,0,0.88) 70%, #000000 100%)",
      backdropFilter: "none",
    }
    : {
      background:
        "linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.7) 35%, rgba(255,255,255,0.94) 70%, #FFFFFF 100%)",
      backdropFilter: "none",
    }

  const secondaryTextClass = backgroundIsDark ? "text-white/40" : "text-black/40"
  const secondaryPlaceholderClass = backgroundIsDark ? "placeholder:text-white/40" : "placeholder:text-black/40"
  const overlayTextClass = backgroundIsDark ? "text-white" : "text-[#262626]"
  const prevVendTextClass = backgroundIsDark ? "text-white" : "text-[#262626]"

  return (
    <section
      ref={sectionRef}
      className="mx-auto flex w-full flex-col items-center justify-center px-0 py-0 min-[851px]:pt-[15px] min-[851px]:pb-[15px]"
    >
      <div className="w-full min-w-[600px] max-w-[1182px] max-[850px]:min-w-0" style={fitStyle}>
        <div ref={gridRef} className="grid w-full grid-cols-1 gap-0 overflow-visible min-[851px]:grid-cols-4 min-[851px]:gap-[12px]">
          {cells.map((cell, idx) => {
            const hasImage = Boolean(cell.src)
            const isDragOver = dragOverIdx === idx
            const isEditorOpen = openEditorIdx === idx

            const col = idx % 4
            const placement: "right" | "left" = col === 3 ? "left" : "right"

            const wbId = `wb-${gridId}-${idx}`
            const imgStyle = editsToImgStyle(cell.edits, wbId)
            const imageHref = normalizePortfolioImageUrl(cell.href ?? "")
            const titleText = cleanImageText(cell.title, "Title")
            const descriptionText = cleanImageText(cell.description, "Short description")
            const showText = editable || Boolean(titleText || descriptionText)
            const patchCell = (patch: Partial<Cell>) => updateCells((prev) => prev.map((item, index) => index === idx ? { ...item, ...patch } : item))

            return (
              <div
                key={cell.id ?? String(idx)}
                style={cardStyle}
                className={`
                  group relative focus-within:z-[200]
                  aspect-[274/345] min-h-0
                  w-full
                  overflow-visible
                  rounded-none min-[851px]:rounded-[15px]
                  transition
                  ${isEditorOpen ? "z-[200]" : "z-[0]"}
                `}
                onDragOver={(e) => onDragOver(idx, e)}
                onDragLeave={(e) => onDragLeave(idx, e)}
                onDrop={(e) => onDrop(idx, e)}
              >
                <input
                  ref={(el) => {
                    inputsRef.current[idx] = el
                  }}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => onInputChange(idx, e)}
                />

                <div
                  className={[
                    "absolute inset-0 overflow-hidden rounded-none min-[851px]:rounded-[15px]",
                    cardShellClass,
                  ].join(" ")}
                  style={cardShellStyle}
                >
                  {editable ? <button
                    type="button"
                    className={[
                      "absolute inset-0 z-[0] bg-transparent",
                      editable ? "cursor-pointer" : "cursor-default",
                    ].join(" ")}
                    aria-label={`Upload image ${idx + 1}`}
                    onClick={() => {
                      if (!editable) return
                      if (isEditorOpen) return
                      openFilePicker(idx)
                    }}
                  /> : <div className="absolute inset-0 z-[0]" />}
                  {!editable && hasImage && imageHref && <a href={imageHref} target="_blank" rel="noopener noreferrer" aria-label={`Open ${cell.title || `image ${idx + 1}`} (opens in new tab)`} className="absolute inset-0 z-[2] focus-visible:outline-2 focus-visible:outline-offset-[-4px]" />}

                  {hasImage ? (
                    <>
                      <WhiteBalanceFilter id={wbId} temperature={cell.edits?.temperature ?? 50} />
                      <ReframedImage src={cell.src!} alt={cell.title || ""} edits={cell.edits ?? DEFAULT_EDITS} filter={imgStyle.filter} />
                    </>
                  ) : null}

                  {!hasImage && (
                    <div className="pointer-events-none absolute inset-0 z-[1] flex flex-col items-center justify-center gap-[5px]">
                      <div className="flex h-[52px] w-[52px] items-center justify-center text-[#A5A5A5] [&_path]:stroke-[#A5A5A5]">
                        <RecommendedIcon label={RECOMMENDED[idx] ?? "Image"} />
                      </div>

                      <div className="flex flex-col items-center gap-[7px]">
                        <p className={`m-0 text-center font-roboto text-[12px] leading-[14px] ${secondaryTextClass}`}>
                          Recommended:
                        </p>
                        <p className={`m-0 text-center font-roboto text-[17px] leading-[20px] ${secondaryTextClass}`}>
                          {RECOMMENDED[idx] ?? "Image"}
                        </p>
                      </div>
                    </div>
                  )}

                  {showText && (
                    <div
                      className={`
                        pointer-events-none
                        absolute bottom-0 left-0 right-0
                        z-[2]
                        flex flex-col items-start justify-end
                        px-[15px] pb-[8px] pt-[12px]
                        opacity-100 min-[851px]:opacity-0 min-[851px]:group-hover:opacity-100 group-focus-within:opacity-100
                        transition-opacity
                        ${editable ? "min-h-[70px]" : ""}
                      `}
                      style={gradientStyle}
                    >
                      {(editable || titleText) && (
                        <PortfolioImageText
                          value={editable ? cell.title ?? "Title" : titleText}
                          placeholder="Title"
                          label={`image ${idx + 1} title`}
                          editable={editable}
                          onChange={(title) => patchCell({ title })}
                          className={`m-0 w-full font-inter text-[17px] font-normal leading-[140%] ${overlayTextClass}`}
                        />
                      )}
                      {(editable || descriptionText) && (
                        <PortfolioImageText
                          value={editable ? cell.description ?? "Short description" : descriptionText}
                          placeholder="Short description"
                          label={`image ${idx + 1} description`}
                          editable={editable}
                          maxLines={2}
                          onChange={(description) => patchCell({ description })}
                          className={`m-0 w-full font-inter text-[15px] font-normal leading-[140%] ${overlayTextClass}`}
                        />
                      )}
                    </div>
                  )}

                  {editable && isDragOver && (
                    <div className="pointer-events-none absolute inset-0 z-[4] bg-white/20" />
                  )}
                </div>

                {editable && hasImage && <PortfolioImageLinkEditor href={cell.href} label={cell.title || `image ${idx + 1}`} onChange={(href) => patchCell({ href })} />}
                {editable ? (
                  <>
                    <button
                      type="button"
                      aria-label="Image settings"
                      className="
                        absolute right-[10px] top-[10px] z-[10]
                        hidden min-[851px]:group-hover:flex
                        h-[28px] w-[28px]
                        items-center justify-center
                        rounded-full bg-white/90 text-black/60 shadow-sm
                        cursor-pointer
                      "
                      onClick={(e) => {
                        e.stopPropagation()
                        setOpenEditorIdx((cur) => (cur === idx ? null : idx))
                      }}
                    >
                      <SlidersIcon className="size-[18px] text-black/50 [&_path]:stroke-current [&_path]:stroke-[1.25]" />
                    </button>

                    {isEditorOpen && (
                      <EditImagePopover
                        title={`Recommended - ${RECOMMENDED[idx] ?? "Image"}`}
                        imageSrc={cell.src}
                        onClose={() => setOpenEditorIdx(null)}
                        placement={placement}
                        variant="portrait"
                        titleText={cell.title ?? "Title"}
                        descriptionText={cell.description ?? "Short description"}
                        edits={cell.edits ?? { ...DEFAULT_EDITS }}
                        onChangeMeta={({ title, description }) => {
                          updateCells((prev) => {
                            const next = [...prev]
                            const existing = next[idx] ?? { id: String(idx) }
                            next[idx] = { ...existing, title, description }
                            return next
                          })
                        }}
                        onChangeEdits={(nextEdits) => {
                          updateCells((prev) => {
                            const next = [...prev]
                            const existing = next[idx] ?? { id: String(idx) }
                            next[idx] = { ...existing, edits: nextEdits }
                            return next
                          })
                        }}
                      />
                    )}
                  </>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>

      {showPrevVendsSection ? (
        <div ref={vendsRef} className="hidden w-full flex-col items-center gap-[6px] px-2 pt-[15px] min-[851px]:flex">
          <p className={`m-0 text-center font-inter text-[13px] font-normal leading-[16px] ${secondaryTextClass}`}>
            {previousVendsLabel}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-x-[12px] gap-y-[4px]">
            {parsedPrevVends.map((ev, i) => {
              const isEditing = editable && editingIdx === i
              const displayKey = `${ev.title}-${ev.year ?? ""}-${i}`

              return (
                <div key={displayKey} className="group flex items-center gap-[12px]">
                  {i !== 0 ? (
                    <span aria-hidden="true" className={`font-inter text-[16px] font-normal leading-[19px] ${secondaryTextClass}`}>
                      |
                    </span>
                  ) : null}

                  {isEditing ? (
                    <input
                      ref={editInputRef}
                      value={editingValue}
                      onChange={(e) => setEditingValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          saveEditVend()
                        }
                        if (e.key === "Escape") {
                          e.preventDefault()
                          skipBlurSaveRef.current = true
                          cancelEditVend()
                        }
                      }}
                      onBlur={() => {
                        if (skipBlurSaveRef.current) {
                          skipBlurSaveRef.current = false
                          return
                        }
                        saveEditVend()
                      }}
                      className={`w-[240px] bg-transparent text-center font-inter text-[16px] font-normal leading-[19px] outline-none ${prevVendTextClass}`}
                      aria-label="Edit previous vend"
                    />
                  ) : (
                    <span className="relative flex items-baseline">
                      <button
                        type="button"
                        onClick={() => startEditVend(i)}
                        className={["flex items-baseline gap-[6px]", editable ? "cursor-text" : "cursor-default"].join(" ")}
                        aria-label="Edit previous vend"
                      >
                        <span className={`font-inter text-[16px] font-normal leading-[19px] ${prevVendTextClass}`}>
                          {ev.title || ""}
                        </span>
                        {ev.year ? (
                          <span className={`font-inter text-[12px] font-normal italic leading-[140%] ${secondaryTextClass}`}>
                            {ev.year}
                          </span>
                        ) : null}
                      </button>

                      {/* Hover controls float above the event, so they don't add space */}
                      {editable ? (
                        <span className="pointer-events-none absolute bottom-full left-1/2 z-10 flex -translate-x-1/2 items-center gap-[6px] pb-[4px] opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              startEditVend(i)
                            }}
                            aria-label="Edit previous vend"
                            className={`flex h-[16px] w-[16px] cursor-pointer items-center justify-center ${backgroundIsDark ? "text-white" : "text-black"}`}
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
                            className={`flex h-[16px] w-[16px] cursor-pointer items-center justify-center rounded-full ${backgroundIsDark ? "bg-white/40 text-black" : "bg-black/40 text-white"}`}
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
            {editable && localPrevVends.length < 4 ? (
              <div className="flex items-center gap-[12px]">
                {hasAnyEvents ? (
                  <span aria-hidden="true" className={`font-inter text-[16px] font-normal leading-[19px] ${secondaryTextClass}`}>
                    |
                  </span>
                ) : null}

                <input
                  ref={addInputRef}
                  value={newVend}
                  onChange={(e) => setNewVend(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      addVend(newVend)
                    }
                  }}
                  placeholder={vendPlaceholder}
                  aria-label="Add previous vend"
                  // Grows with the text, so it sits in the row like another event
                  size={Math.max((newVend || vendPlaceholder).length, 4)}
                  className={`w-auto bg-transparent text-center font-inter text-[16px] font-normal leading-[19px] ${secondaryTextClass} ${secondaryPlaceholderClass} outline-none`}
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : null
      }


    </section >
  )
}