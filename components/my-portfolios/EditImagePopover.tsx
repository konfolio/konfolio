// components/my-portfolios/EditImagePopover.tsx
"use client"

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react"
import useClickOutside from "@/components/hooks/useClickOutside"

import DeleteIcon from "@/components/icons/DeleteIcon"
import PaletteIcon from "@/components/icons/PaletteIcon"
import ThumbsUpIcon from "@/components/icons/ThumbsUpIcon"

import ArrowRotateIcon from "@/components/icons/ArrowRotateIcon"
import ZoomInIcon from "@/components/icons/ZoomInIcon"
import SunIcon from "@/components/icons/SunIcon"
import CircleHalfIcon from "@/components/icons/CircleHalfIcon"
import ThermometerIcon from "@/components/icons/ThermometerIcon"
import ImagesIcon from "@/components/icons/ImagesIcon"
import WandIcon from "@/components/icons/WandIcon"
import RevertIcon from "@/components/icons/RevertIcon"

import SliderField from "@/components/my-portfolios/SliderField"
import ReframedImage from "@/components/my-portfolios/ReframedImage"
import { LineLimitedTextarea } from "@/components/my-portfolios/PortfolioImageControls"
import { getImageFrame, type ImageFrameMetrics } from "@/lib/imageFraming"
import { computeAutoEnhance } from "@/lib/autoEnhance"
import { WhiteBalanceFilter } from "@/lib/whiteBalance"

export type ImageEdits = {
  rotate: number
  zoom: number
  brightness: number
  contrast: number
  saturation: number
  temperature: number
  panX?: number
  panY?: number
}

type Variant = "square" | "portrait" | "shared"

type Props = {
  title?: string
  imageSrc?: string
  onClose: () => void

  placement?: "right" | "left" // not used for flipping layout anymore
  variant?: Variant

  titleText?: string
  descriptionText?: string
  onChangeMeta?: (next: { title: string; description: string }) => void

  edits?: ImageEdits
  onChangeEdits?: (next: ImageEdits) => void
}

type SliderRowProps = {
  icon: React.ReactNode
  value: number
  onChange: (v: number) => void
  ariaLabel: string
  showFill?: boolean
  fillMode?: "start" | "center"
}

function SliderRow({ icon, value, onChange, ariaLabel, showFill = false, fillMode = "start" }: SliderRowProps) {
  return (
    <div className="w-[181px] h-[16px] flex flex-row items-center gap-[16px]">
      <div className="w-[16px] h-[16px] text-[#262626] flex items-center justify-center overflow-visible shrink-0">
        {icon}
      </div>

      <SliderField
        ariaLabel={ariaLabel}
        value={value}
        onChange={onChange}
        showFill={showFill}
        showTicks
        fillMode={fillMode}
      />
    </div>
  )
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

// Fallback preview size until the card is measured
const DEFAULT_FRAME: Record<Variant, { w: number; h: number }> = {
  square: { w: 284, h: 284 },
  portrait: { w: 274, h: 345 },
  shared: { w: 274, h: 345 },
}

const PAD = 15            // popover inner padding
const GAP = 20            // space between preview and controls
const CONTROLS_W = 181
const CONTROLS_MIN_H = 250 // title + 6 sliders + bottom row

const DEFAULT_EDITS: ImageEdits = {
  rotate: 50,
  zoom: 0,
  brightness: 50,
  contrast: 50,
  saturation: 50,
  temperature: 50,
  panX: 0,
  panY: 0,
}

export default function EditImagePopover({
  title = "Recommended - Most Recent Work",
  imageSrc,
  onClose,
  placement = "right",
  variant = "square",

  titleText = "Title",
  descriptionText = "Short description",
  onChangeMeta,

  edits,
  onChangeEdits,
}: Props) {
  const popoverRef = useRef<HTMLDivElement | null>(null)
  useClickOutside(popoverRef, onClose, { enabled: true, closeOnEsc: true })

  const wbId = `wb-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
  const [shiftX, setShiftX] = useState(0)
  const [frameMetrics, setFrameMetrics] = useState<ImageFrameMetrics | null>(null)
  // Hide the popover until its preview image has loaded and been measured
  const [forceShow, setForceShow] = useState(false)
  useEffect(() => {
    // Safety net: show anyway if the image never reports metrics (e.g. failed load)
    const t = setTimeout(() => setForceShow(true), 300)
    return () => clearTimeout(t)
  }, [])

  const visible = !imageSrc || frameMetrics !== null || forceShow
  const [dragging, setDragging] = useState(false)
  const [enhancing, setEnhancing] = useState(false)
  const dragRef = useRef<{ pointerId: number; x: number; y: number; panX: number; panY: number } | null>(null)

  const clampToViewport = () => {
    const el = popoverRef.current
    if (!el) return

    const rect = el.getBoundingClientRect()
    const margin = 12

    const overflowRight = rect.right - (window.innerWidth - margin)
    const overflowLeft = margin - rect.left

    let nextShift = 0
    if (overflowRight > 0) nextShift -= overflowRight
    if (overflowLeft > 0) nextShift += overflowLeft

    setShiftX((cur) => (Math.abs(cur - nextShift) > 0.5 ? nextShift : cur))
  }

  // Match the preview to the card the popover opens over, so the image doesn't jump in size
  const [frame, setFrame] = useState(DEFAULT_FRAME[variant])

  useLayoutEffect(() => {
    const card = popoverRef.current?.parentElement
    if (!card) return

    const measure = () => {
      // offsetWidth/Height ignore transforms, so they give the card's real layout size
      const w = card.offsetWidth
      const h = card.offsetHeight
      if (!w || !h) return
      setFrame((cur) => (cur.w === w && cur.h === h ? cur : { w, h }))
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(card)
    return () => observer.disconnect()
  }, [])

  const controlsH = Math.max(frame.h, CONTROLS_MIN_H)
  const popoverW = PAD + frame.w + GAP + CONTROLS_W + PAD
  const popoverH = PAD + controlsH + PAD

  // ✅ Clamp ONLY when the popover opens / variant changes / image changes
  // ❌ Do NOT clamp on title/description typing (that causes the "jump")
  useEffect(() => {
    const raf = requestAnimationFrame(() => clampToViewport())
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant, placement, imageSrc, popoverW])

  // ✅ Also clamp on resize (and optionally scroll)
  useEffect(() => {
    const onResize = () => clampToViewport()
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const mergedEdits = { ...DEFAULT_EDITS, ...edits }
  const setEdit = (patch: Partial<ImageEdits>) => {
    const next: ImageEdits = { ...mergedEdits, ...patch }
    if (frameMetrics) {
      const f = getImageFrame(frameMetrics, next)
      next.panX = f.panX
      next.panY = f.panY
    }
    onChangeEdits?.(next)
  }

  const onMagicWand = async () => {
    if (!imageSrc || enhancing) return
    setEnhancing(true)
    try {
      const result = await computeAutoEnhance(imageSrc)
      setEdit(result)
    } finally {
      setEnhancing(false)
    }
  }

  const rotateDeg = useMemo(() => ((clamp(mergedEdits.rotate, 0, 100) - 50) / 50) * 180, [mergedEdits.rotate])
  const zoomScale = useMemo(() => 1 + (clamp(mergedEdits.zoom, 0, 100) / 100) * 1.0, [mergedEdits.zoom])

  const brightnessVal = useMemo(
    () => 0.5 + (clamp(mergedEdits.brightness, 0, 100) / 100) * 1.0,
    [mergedEdits.brightness]
  )
  const contrastVal = useMemo(
    () => 0.5 + (clamp(mergedEdits.contrast, 0, 100) / 100) * 1.0,
    [mergedEdits.contrast]
  )
  const saturateVal = useMemo(() => clamp(mergedEdits.saturation, 0, 100) / 50, [mergedEdits.saturation])

  const imgStyle = useMemo<React.CSSProperties>(() => {
    return {
      transformOrigin: "center",
      transform: `scale(${zoomScale}) rotate(${rotateDeg}deg) scale(1.02)`,
      filter: `url(#${wbId}) brightness(${brightnessVal}) contrast(${contrastVal}) saturate(${saturateVal})`,
      transition: "transform 120ms linear, filter 120ms linear",
      willChange: "transform, filter",
    }
  }, [wbId, zoomScale, rotateDeg, brightnessVal, contrastVal, saturateVal])

  const RECOMMENDED_RE = /^\s*recommended\s*[-–—:]?\s*/i
  const isRecommended = RECOMMENDED_RE.test(title)
  const titleLabel = isRecommended ? title.replace(RECOMMENDED_RE, "") : title
  const onReset = () => {
    onChangeEdits?.({ ...DEFAULT_EDITS })
  }

  return (
    <div
      ref={popoverRef}
      className="
        absolute left-[-15px] top-[-15px]
        rounded-[20px]
        bg-[rgba(255,255,255,0.9)]
        shadow-[4px_4px_15px_rgba(0,0,0,0.05)]
        backdrop-blur-[5px]
        z-[50]
      "
      style={{
        width: popoverW,
        height: popoverH,
        transform: shiftX ? `translate3d(${shiftX}px, 0, 0)` : undefined,
        opacity: visible ? 1 : 0,
        transition: "opacity 120ms ease-out",
      }}
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Edit image"
    >
      <WhiteBalanceFilter id={wbId} temperature={mergedEdits.temperature} />

      {/* Preview area */}
      <div
        className={`
          absolute left-[15px] top-[15px]
          rounded-[15px]
          overflow-hidden
          bg-[rgba(165,165,165,0.068)]
          backdrop-blur-[7.58px]
          ${imageSrc ? (dragging ? "cursor-grabbing" : "cursor-grab") : ""}
        `}
        tabIndex={imageSrc ? 0 : undefined}
        role="group"
        aria-label="Image framing. Drag to move the image, or use arrow keys. Press Home to center."
        style={{
          width: frame.w,
          height: frame.h,
          touchAction: imageSrc ? "none" : undefined,
          userSelect: dragging ? "none" : undefined,
          boxShadow: [
            "0 0 0 1.25px rgba(255,255,255,0.95)",
            "0 0 18px rgba(255,255,255,0.55)",
            "0 0 40px rgba(255,255,255,0.25)",
            "2px 4px 25px rgba(165, 165, 165, 0.10)",
            "inset 0 0 0 2px rgba(255,255,255,0.88)",
            "inset 2.14645px 2.00046px 9.24px rgba(165,165,165,0.126)",
            "inset 1.21725px 1.13446px 4.62px rgba(165,165,165,0.126)",
          ].join(", "),
        }}
        onPointerDown={(event) => {
          if (!imageSrc || !frameMetrics || event.button !== 0 || event.isPrimary === false) return
          if ((event.target as HTMLElement).closest("input, button, textarea, a")) return
          event.preventDefault()
          event.stopPropagation()
          const f = getImageFrame(frameMetrics, mergedEdits)
          dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, panX: f.panX, panY: f.panY }
          event.currentTarget.setPointerCapture(event.pointerId)
          event.currentTarget.focus()
          setDragging(true)
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current
          if (!drag || !frameMetrics || drag.pointerId !== event.pointerId) return
          event.preventDefault()
          setEdit({
            panX: drag.panX + ((event.clientX - drag.x) / frameMetrics.frameWidth) * 100,
            panY: drag.panY + ((event.clientY - drag.y) / frameMetrics.frameHeight) * 100,
          })
        }}
        onPointerUp={(event) => {
          if (dragRef.current?.pointerId !== event.pointerId) return
          dragRef.current = null
          setDragging(false)
          if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
        }}
        onPointerCancel={() => { dragRef.current = null; setDragging(false) }}
        onLostPointerCapture={() => { dragRef.current = null; setDragging(false) }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || !imageSrc || !frameMetrics) return
          const step = event.shiftKey ? 5 : 1
          const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
          if (event.key === "Home") { event.preventDefault(); setEdit({ panX: 0, panY: 0 }) }
          else if (delta[event.key]) {
            event.preventDefault()
            const f = getImageFrame(frameMetrics, mergedEdits)
            setEdit({ panX: f.panX + delta[event.key][0], panY: f.panY + delta[event.key][1] })
          }
        }}
      >
        {imageSrc ? (
          <ReframedImage src={imageSrc} alt={titleText} edits={mergedEdits} filter={imgStyle.filter} onMetrics={setFrameMetrics} />
        ) : null}

        {/* Editable overlay */}
        <div className="absolute left-0 right-0 bottom-0 z-[2]">
          <div
            className="absolute left-[-2px] right-[-2px] bottom-[-2px]"
            style={{
              height: 112,
              borderBottomLeftRadius: 16,
              borderBottomRightRadius: 16,
              background:
                "linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.7) 45%, rgba(255,255,255,0.94) 75%, #FFFFFF 100%)",
            }}
          />

          <div
            className="absolute left-0 right-0 bottom-0"
            style={{
              height: 100,
              borderBottomLeftRadius: 15,
              borderBottomRightRadius: 15,
              boxShadow: "inset 0 -2px 0 rgba(255,255,255,0.88)",
            }}
          />

          <div className="relative min-h-[70px] px-[15px] pt-[15px] pb-[8px] flex flex-col justify-end items-start">
            <input
              value={titleText}
              onChange={(e) => onChangeMeta?.({ title: e.target.value, description: descriptionText })}
              className="w-full bg-transparent outline-none font-inter font-normal text-[17px] leading-[140%] text-[#262626]"
            />
            <LineLimitedTextarea
              value={descriptionText}
              maxLines={2}
              onChange={(description) => onChangeMeta?.({ title: titleText, description })}
              className="block w-full bg-transparent outline-none font-inter font-normal text-[15px] leading-[150%] text-[#262626]"
            />
          </div>
        </div>
      </div>

      {/* Controls */}
      <div
        className="absolute top-[15px] w-[181px] flex flex-col justify-between items-start"
        style={{ left: PAD + frame.w + GAP, height: controlsH }}
      >
        <div className="w-[181px] h-[25px] flex flex-row items-start gap-[10px] relative">
          <p
            className={`m-0 flex w-[155px] h-[25px] items-start gap-[5px] font-inter font-normal text-[12px] leading-[130%] ${isRecommended ? "text-[#262626]" : "text-[#A5A5A5]"
              }`}
          >
            {isRecommended ? (
              <ThumbsUpIcon className="size-[14px] shrink-0 mt-[1px] [&_path]:stroke-[1.2]" title="Recommended" />
            ) : null}
            <span>{titleLabel}</span>
          </p>

          <button
            type="button"
            aria-label="Close"
            className="w-[16px] h-[16px] flex items-center justify-center cursor-pointer"
            onClick={onClose}
          >
            <span className="inline-flex scale-[1.5] origin-center">
              <DeleteIcon />
            </span>
          </button>
        </div>

        <div className="w-[181px] h-[186px] flex flex-col items-start gap-[18px]">
          <SliderRow icon={<ArrowRotateIcon />} value={mergedEdits.rotate} onChange={(v2) => setEdit({ rotate: v2 })} ariaLabel="Rotate" showFill fillMode="center" />
          <SliderRow icon={<ZoomInIcon />} value={mergedEdits.zoom} onChange={(v2) => setEdit({ zoom: v2 })} ariaLabel="Zoom" showFill fillMode="start" />
          <SliderRow icon={<SunIcon />} value={mergedEdits.brightness} onChange={(v2) => setEdit({ brightness: v2 })} ariaLabel="Brightness" showFill fillMode="start" />
          <SliderRow icon={<CircleHalfIcon />} value={mergedEdits.contrast} onChange={(v2) => setEdit({ contrast: v2 })} ariaLabel="Contrast" showFill fillMode="start" />
          <SliderRow icon={<PaletteIcon size={16} className="block" />} value={mergedEdits.saturation} onChange={(v2) => setEdit({ saturation: v2 })} ariaLabel="Saturation" showFill fillMode="start" />
          <SliderRow icon={<ThermometerIcon />} value={mergedEdits.temperature} onChange={(v2) => setEdit({ temperature: v2 })} ariaLabel="Temperature" showFill fillMode="start" />
        </div>

        <div className="w-[181px] h-[16px] flex flex-row justify-between items-center">
          <div className="w-[47px] h-[16px] flex flex-row justify-between items-center gap-[15px]">
            <button type="button" aria-label="Images" className="w-[16px] h-[16px] text-[#262626] cursor-pointer">
              <ImagesIcon />
            </button>

            <button
              type="button"
              aria-label="Auto-enhance"
              disabled={!imageSrc || enhancing}
              onClick={onMagicWand}
              className="w-[16px] h-[16px] text-[#262626] cursor-pointer disabled:cursor-default disabled:opacity-40"
            >
              <WandIcon />
            </button>
          </div>

          <button type="button" aria-label="Revert" className="w-[16px] h-[16px] text-[#262626] cursor-pointer" onClick={onReset}>
            <RevertIcon />
          </button>
        </div>
      </div>
    </div>
  )
}