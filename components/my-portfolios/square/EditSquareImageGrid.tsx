"use client"

import { useEffect, useId, useRef, useState } from "react"
import RecommendedIcon from "@/components/my-portfolios/RecommendedIcon"
import SlidersIcon from "@/components/icons/SlidersIcon"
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
  images?: Cell[]
  onChangeImages?: (images: Cell[]) => void
  backgroundIsDark?: boolean
}

const RECOMMENDED = [
  "Your Product",
  "Most Recent Work",
  "Your Product",
  "Most Recent Work",
  "You & Table Display",
  "Most Recent Work",
  "Your Product",
  "Most Recent Work",
  "Your Product",
]

const MOBILE_ORDER_CLASSES = [
  "order-5 min-[701px]:order-none",
  "order-1 min-[701px]:order-none",
  "order-6 min-[701px]:order-none",
  "order-2 min-[701px]:order-none",
  "order-9 min-[701px]:order-none",
  "order-3 min-[701px]:order-none",
  "order-7 min-[701px]:order-none",
  "order-4 min-[701px]:order-none",
  "order-8 min-[701px]:order-none",
]

const DEFAULT_EDITS: ImageEdits = {
  rotate: 50,
  zoom: 0,
  brightness: 50,
  contrast: 50,
  saturation: 50,
  temperature: 50,
}

function makeDefaultCells(): Cell[] {
  return Array.from({ length: 9 }).map((_, i) => ({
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

export default function EditSquareImageGrid({
  editable = true,
  images,
  onChangeImages,
  backgroundIsDark = false,
}: Props) {
  const [cells, setCells] = useState<Cell[]>(() => {
    const incoming = images?.slice(0, 9)
    return incoming && incoming.length > 0
      ? incoming.concat(makeDefaultCells()).slice(0, 9)
      : makeDefaultCells()
  })

  const gridId = useId().replace(/[^a-zA-Z0-9_-]/g, "")
  const syncingFromPropsRef = useRef(false)

  useEffect(() => {
    if (!images) return
    syncingFromPropsRef.current = true

    const incoming = images.slice(0, 9)
    const next =
      incoming.length > 0
        ? incoming.concat(makeDefaultCells()).slice(0, 9)
        : makeDefaultCells()

    setCells(next)
  }, [images])

  const inputsRef = useRef<(HTMLInputElement | null)[]>([])
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)
  const objectUrls = useRef<string[]>([])
  const pendingEmitRef = useRef<Cell[] | null>(null)
  const [openEditorIdx, setOpenEditorIdx] = useState<number | null>(null)

  useEffect(() => {
    return () => {
      objectUrls.current.forEach((u) => URL.revokeObjectURL(u))
      objectUrls.current = []
    }
  }, [])

  const updateCells = (updater: (prev: Cell[]) => Cell[]) => {
    setCells((prev) => {
      const next = updater(prev)
      pendingEmitRef.current = next
      return next
    })
  }

  useEffect(() => {
    if (!editable) {
      pendingEmitRef.current = null
      return
    }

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
  }, [cells, onChangeImages, editable])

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
  const secondaryTextClass = backgroundIsDark ? "text-white/40" : "text-black/40"
  const secondaryPlaceholderClass = backgroundIsDark ? "placeholder:text-white/40" : "placeholder:text-black/40"
  return (
    <section className="flex w-full min-w-0 max-w-[922px] flex-1 flex-col items-center justify-center py-0 min-[701px]:py-[30px]">
      <div className="w-full max-w-[922px] min-[701px]:max-w-[min(922px,calc(100dvh_-_60px))]">
        <div className="grid w-full grid-cols-1 gap-0 min-[701px]:grid-cols-3 min-[701px]:gap-[10px] min-[1200px]:gap-[15px]">
          {cells.map((cell, idx) => {
            const hasImage = Boolean(cell.src)
            const isDragOver = dragOverIdx === idx
            const isEditorOpen = openEditorIdx === idx
            const col = idx % 3
            const placement: "right" | "left" = col === 2 ? "left" : "right"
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
                className={[
                  "group relative aspect-square w-full min-h-0 overflow-visible rounded-none min-[701px]:rounded-[15px] focus-within:z-[200]",
                  MOBILE_ORDER_CLASSES[idx] ?? "order-none",
                ].join(" ")}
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
                    "relative w-full h-full",
                    "rounded-none min-[701px]:rounded-[15px]",
                    "overflow-hidden",
                    "bg-[rgba(165,165,165,0.068)] backdrop-blur-[7.58px]",

                    backgroundIsDark
                      ? "shadow-none"
                      : "shadow-none min-[701px]:shadow-[0_0_0_1.25px_rgba(255,255,255,0.95),0_0_18px_rgba(255,255,255,0.55),0_0_40px_rgba(255,255,255,0.25),2px_4px_25px_rgba(165,165,165,0.10),inset_2.14645px_2.00046px_9.24px_rgba(165,165,165,0.126),inset_1.21725px_1.13446px_4.62px_rgba(165,165,165,0.126),inset_0_0_0_2px_rgba(255,255,255,0.88)]",
                  ].join(" ")}
                >
                  {editable ? (
                    <button
                      type="button"
                      className="absolute inset-0 z-[0] bg-transparent cursor-pointer"
                      aria-label={`Upload image ${idx + 1}`}
                      onClick={() => {
                        if (isEditorOpen) return
                        openFilePicker(idx)
                      }}
                    >
                      <span className="sr-only">Upload</span>
                    </button>
                  ) : (
                    hasImage && imageHref ? (
                      <a href={imageHref} target="_blank" rel="noopener noreferrer" aria-label={`Open ${titleText || `image ${idx + 1}`} (opens in new tab)`} className="absolute inset-0 z-[2] focus-visible:outline-2 focus-visible:outline-offset-[-4px]" />
                    ) : <div className="absolute inset-0 z-[0]" />
                  )}

                  {hasImage ? (
                    <>
                      <WhiteBalanceFilter id={wbId} temperature={cell.edits?.temperature ?? 50} />
                      <ReframedImage src={cell.src!} alt={titleText} edits={cell.edits ?? DEFAULT_EDITS} filter={imgStyle.filter} />
                    </>
                  ) : null}

                  {!hasImage && (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-[5px] z-[2]">
                      <div className="w-[52px] h-[52px] flex items-center justify-center text-[#A5A5A5] [&_path]:stroke-[#A5A5A5]">
                        <RecommendedIcon label={RECOMMENDED[idx]} />
                      </div>

                      <div className="flex flex-col items-center gap-[7px]">
                        <p className={`m-0 font-roboto text-[12px] leading-[14px] ${secondaryTextClass} text-center`}>
                          Recommended:
                        </p>

                        <p className={`m-0 font-roboto text-[17px] leading-[20px] ${secondaryTextClass} text-center`}>
                          {RECOMMENDED[idx]}
                        </p>
                      </div>
                    </div>
                  )}

                  {showText && (
                    <div className="pointer-events-none absolute left-0 right-0 bottom-0 opacity-100 min-[701px]:opacity-0 min-[701px]:group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity z-[3]">
                      <div
                        className="absolute left-[-2px] right-[-2px] bottom-[-2px]"
                        style={{
                          height: 112,
                          background: backgroundIsDark
                            ? "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.65) 45%, rgba(0,0,0,0.88) 75%, #000000 100%)"
                            : "linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.7) 45%, rgba(255,255,255,0.94) 75%, #FFFFFF 100%)",
                        }}
                      />

                      <div
                        className={`absolute left-0 right-0 bottom-0 px-[15px] pt-[15px] pb-[8px] flex flex-col justify-end items-start ${editable ? "min-h-[70px]" : ""
                          }`}
                      >
                        {(editable || titleText) && (
                          <PortfolioImageText
                            value={editable ? cell.title ?? "Title" : titleText}
                            placeholder="Title"
                            label={`image ${idx + 1} title`}
                            editable={editable}
                            onChange={(title) => patchCell({ title })}
                            className={[
                              "m-0 w-full font-inter font-normal text-[17px] leading-[140%]",
                              backgroundIsDark ? "text-white" : "text-[#262626]",
                            ].join(" ")}
                          />
                        )}
                        {(editable || descriptionText) && (
                          <PortfolioImageText
                            value={editable ? cell.description ?? "Short description" : descriptionText}
                            placeholder="Short description"
                            label={`image ${idx + 1} description`}
                            editable={editable}
                            onChange={(description) => patchCell({ description })}
                            maxLines={2}
                            className={[
                              "m-0 w-full font-inter font-normal text-[15px] leading-[150%]",
                              backgroundIsDark ? "text-white" : "text-[#262626]",
                            ].join(" ")}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {editable && isDragOver ? (
                    <div className="pointer-events-none absolute inset-0 z-[4] bg-white/20" />
                  ) : null}
                </div>

                {editable && hasImage && <PortfolioImageLinkEditor href={cell.href} label={cell.title || `image ${idx + 1}`} onChange={(href) => patchCell({ href })} />}
                {editable ? (
                  <>
                    <button
                      type="button"
                      aria-label="Image settings"
                      className="
                        absolute right-[10px] top-[10px] z-[10]
                        hidden min-[701px]:group-hover:flex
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
                      <SlidersIcon className="size-[18px] [&_path]:stroke-current [&_path]:stroke-[1.5]" />
                    </button>

                    {isEditorOpen && (
                      <EditImagePopover
                        title={`Recommended - ${RECOMMENDED[idx]}`}
                        imageSrc={cell.src}
                        onClose={() => setOpenEditorIdx(null)}
                        placement={placement}
                        variant="square"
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
    </section>
  )
}