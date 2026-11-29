"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import ImageIcon from "@/components/icons/ImageIcon"
import SlidersIcon from "@/components/icons/SlidersIcon"
import PencilIcon from "@/components/icons/PencilIcon"
import { X } from "lucide-react"
import EditImagePopover, { type ImageEdits } from "@/components/my-portfolios/EditImagePopover"
import { PortfolioImageLinkEditor, PortfolioImageText } from "@/components/my-portfolios/PortfolioImageControls"
import ReframedImage from "@/components/my-portfolios/ReframedImage"
import KonfolioLogoInline from "@/components/my-portfolios/KonfolioLogoInline"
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

const DEFAULT_EDITS: ImageEdits = {
  rotate: 50,
  zoom: 0,
  brightness: 50,
  contrast: 50,
  saturation: 50,
  temperature: 50,
}

const MAX_VENDS = 4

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

export default function EditSharedImageGrid({
  editable = true,
  backgroundIsDark = false,
  images,
  onChangeImages,
  previousVendsLabel = "Previous Vends",
  previousVends = [],
  onChangePreviousVends,
}: Props) {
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

  /* ---------- previous vends (laptop+) ---------- */
  const [localPrevVends, setLocalPrevVends] = useState<string[]>([])
  const [newVend, setNewVend] = useState("")
  const addInputRef = useRef<HTMLInputElement | null>(null)
  const [editingIdx, setEditingIdx] = useState<number | null>(null)
  const [editingValue, setEditingValue] = useState("")
  const editInputRef = useRef<HTMLInputElement | null>(null)
  const lastSyncedPrevRef = useRef<string[]>([])

  useEffect(() => {
    const next = (previousVends ?? []).map((s) => (s || "").trim()).filter(Boolean).slice(0, MAX_VENDS)
    if (arraysEqual(next, lastSyncedPrevRef.current)) return
    lastSyncedPrevRef.current = next
    setLocalPrevVends(next)
    setEditingIdx(null)
    setEditingValue("")
  }, [previousVends])

  useEffect(() => {
    if (!editable || editingIdx === null) return
    window.setTimeout(() => {
      editInputRef.current?.focus()
      editInputRef.current?.select()
    }, 0)
  }, [editingIdx, editable])

  const commitPrevVends = (next: string[]) => {
    const normalized = next.map((s) => (s || "").trim()).filter(Boolean).slice(0, MAX_VENDS)
    setLocalPrevVends(normalized)
    lastSyncedPrevRef.current = normalized
    onChangePreviousVends?.(normalized)
  }

  const addVend = (raw: string) => {
    const text = (raw || "").trim()
    if (!editable || !text || localPrevVends.length >= MAX_VENDS) return
    commitPrevVends([...localPrevVends, text])
    setNewVend("")
    addInputRef.current?.focus()
  }

  const cancelEditVend = () => {
    setEditingIdx(null)
    setEditingValue("")
  }

  const startEditVend = (idx: number) => {
    if (!editable) return
    setEditingIdx(idx)
    setEditingValue((localPrevVends[idx] ?? "").trim())
  }

  const saveEditVend = () => {
    if (!editable || editingIdx === null) return
    const next = [...localPrevVends]
    const text = editingValue.trim()
    if (text) next[editingIdx] = text
    else next.splice(editingIdx, 1)
    commitPrevVends(next)
    cancelEditVend()
  }

  const deleteVend = (idx: number) => {
    if (!editable) return
    commitPrevVends(localPrevVends.filter((_, i) => i !== idx))
    if (editingIdx === idx) cancelEditVend()
  }

  const parsedPrevVends = useMemo(() => localPrevVends.map(parseEventLine), [localPrevVends])
  const showPrevVendsSection = editable || localPrevVends.length > 0

  /* ---------- styles ---------- */
  const cardShellClass = backgroundIsDark
    ? "border-0 bg-[rgba(165,165,165,0.068)] backdrop-blur-[7.58px]"
    : "border-0 sm:border sm:border-white bg-[rgba(165,165,165,0.068)] backdrop-blur-[7.58px]"

  const cardShellStyle: React.CSSProperties = backgroundIsDark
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

  return (
    <section
      className={[
        "mx-auto flex w-full flex-col items-center lg:pt-5",
        editable ? "pb-[90px] lg:pb-[100px]" : "",
      ].join(" ")}
    >
      <div className="w-full max-w-[1141px] sm:px-5 lg:px-6 min-[1190px]:px-0">
        <div className="grid w-full grid-cols-1 gap-0 sm:grid-cols-2 sm:gap-[15px] lg:grid-cols-4">
          {cells.map((cell, idx) => {
            const hasImage = Boolean(cell.src)
            const isEditorOpen = openEditorIdx === idx
            // Right-hand column opens the popover leftward (works for 2 and 4 columns)
            const placement: "right" | "left" = idx % 2 === 1 ? "left" : "right"
            const imageHref = normalizePortfolioImageUrl(cell.href ?? "")

            return (
              <div
                key={cell.id ?? String(idx)}
                className={`group relative aspect-[274/345] w-full overflow-visible rounded-none transition focus-within:z-[200] sm:rounded-[15px] ${isEditorOpen ? "z-[200]" : "z-0"}`}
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
                  className={`relative h-full w-full overflow-hidden rounded-none sm:rounded-[15px] ${cardShellClass}`}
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
                      <div className="flex h-[52px] w-[52px] items-center justify-center text-[#A5A5A5] [&_path]:fill-[#A5A5A5] [&_path]:stroke-[#A5A5A5]">
                        <ImageIcon />
                      </div>
                      <div className="flex flex-col items-center gap-[7px]">
                        <p className={`m-0 text-center font-roboto text-[12px] leading-[14px] ${secondaryTextClass}`}>Recommended:</p>
                        <p className={`m-0 text-center font-roboto text-[17px] leading-[20px] ${secondaryTextClass}`}>
                          {RECOMMENDED[idx] ?? "Image"}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {/* Title overlay: always on mobile/tablet, hover/focus on laptop */}
                  <div
                    className="pointer-events-none absolute bottom-0 left-0 right-0 z-[2] flex h-[70px] flex-col items-start justify-end px-[15px] pb-[10px] pt-[12px] opacity-100 transition-opacity group-focus-within:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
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
                        title={`Recommended - ${RECOMMENDED[idx] ?? "Image"}`}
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

      {/* Previous vends: laptop+ (mobile shows them in the profile accordion) */}
      {showPrevVendsSection ? (
        <div className="hidden w-full flex-col items-center gap-[6px] px-2 pt-[15px] lg:flex">
          <p className={`m-0 text-center font-inter text-[13px] font-normal leading-[16px] ${secondaryTextClass}`}>
            {previousVendsLabel}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-x-[6px] gap-y-[4px]">
            {parsedPrevVends.map((ev, i) => {
              const isEditing = editable && editingIdx === i
              return (
                <div key={`${ev.title}-${ev.year ?? ""}-${i}`} className="group flex items-center gap-[6px]">
                  {i !== 0 ? (
                    <span aria-hidden="true" className={`font-inter text-[16px] leading-[19px] ${secondaryTextClass}`}>|</span>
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
                          cancelEditVend()
                        }
                      }}
                      onBlur={saveEditVend}
                      aria-label="Edit previous vend"
                      className={`w-[240px] bg-transparent text-center font-inter text-[16px] leading-[19px] outline-none ${primaryTextClass}`}
                    />
                  ) : (
                    <>
                      {editable ? (
                        <button
                          type="button"
                          onClick={() => startEditVend(i)}
                          className="flex cursor-text items-baseline gap-[6px]"
                          aria-label={`Edit previous vend: ${ev.title}`}
                        >
                          <span className={`font-inter text-[16px] leading-[19px] ${primaryTextClass}`}>{ev.title}</span>
                          {ev.year ? (
                            <span className={`font-inter text-[12px] italic leading-[140%] ${secondaryTextClass}`}>{ev.year}</span>
                          ) : null}
                        </button>
                      ) : (
                        <span className="flex items-baseline gap-[6px]">
                          <span className={`font-inter text-[16px] leading-[19px] ${primaryTextClass}`}>{ev.title}</span>
                          {ev.year ? (
                            <span className={`font-inter text-[12px] italic leading-[140%] ${secondaryTextClass}`}>{ev.year}</span>
                          ) : null}
                        </span>
                      )}

                      {editable ? (
                        <span className="pointer-events-none ml-[4px] flex items-center gap-[6px] opacity-0 transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => startEditVend(i)}
                            aria-label="Edit previous vend"
                            className={`flex h-[16px] w-[16px] cursor-pointer items-center justify-center ${iconColorClass}`}
                          >
                            <PencilIcon className="h-[16px] w-[16px]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteVend(i)}
                            aria-label="Delete previous vend"
                            className={`flex h-[16px] w-[16px] cursor-pointer items-center justify-center rounded-full ${backgroundIsDark ? "bg-white/40 text-black" : "bg-black/40 text-white"}`}
                          >
                            <X className="h-[14px] w-[14px]" />
                          </button>
                        </span>
                      ) : null}
                    </>
                  )}
                </div>
              )
            })}
          </div>

          {editable && localPrevVends.length < MAX_VENDS ? (
            <input
              ref={addInputRef}
              value={newVend}
              onChange={(e) => setNewVend(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return
                e.preventDefault()
                addVend(newVend)
              }}
              aria-label="Add previous vend"
              placeholder={localPrevVends.length > 0 ? "Type an event..." : "Vended Event 2025"}
              className={`w-full max-w-[258px] bg-transparent text-center font-inter text-[16px] leading-[19px] outline-none ${secondaryTextClass} ${secondaryPlaceholderClass}`}
            />
          ) : null}
        </div>
      ) : null}

      {/* Published footer */}
      {!editable ? (
        <div className="flex w-full justify-center py-5 lg:pt-[30px]">
          <KonfolioLogoInline color={backgroundIsDark ? "#FFFFFF" : "#262626"} />
        </div>
      ) : null}
    </section>
  )
}