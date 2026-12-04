"use client"

import { useEffect, useRef, useState } from "react"
import ArrowDown from "@/components/icons/ArrowDown"
import BrushIcon from "@/components/icons/BrushIcon"
import OpenTabIcon from "@/components/icons/OpenTabIcon"
import SecondaryButton from "@/components/buttons/SecondaryButton"
import ColorPicker from "@/components/my-portfolios/ColorPicker"

type Picker = "banner" | "background" | null

type Props = {
  publishLabel?: string
  onPublish?: () => void
  onOpenPreview?: () => void
  bannerColor: string
  backgroundColor: string
  onChangeBannerColor: (hex: string) => void
  onChangeBackgroundColor: (hex: string) => void
  bannerSwatches: string[]
  backgroundSwatches: string[]
  onChangeBannerSwatches: (next: string[]) => void
  onChangeBackgroundSwatches: (next: string[]) => void
  defaultOpen?: boolean
}

// Fixed bottom-left; lines up with the back arrow on laptop
const SHELL = "fixed bottom-5 left-5 z-[150] lg:left-[28px] min-[1440px]:left-[100px]"
const PILL = "flex h-[50px] items-center rounded-full bg-white shadow-[0_4px_25px_rgba(0,0,0,0.10)]"
const SWATCH =
  "relative h-[36px] w-[36px] shrink-0 cursor-pointer overflow-hidden rounded-full border border-[rgba(165,165,165,0.5)]"
const CHEVRON = "text-[#262626] [&_path]:stroke-[#262626]"

export default function SharedEditToolbar({
  publishLabel = "Publish",
  onPublish,
  onOpenPreview,
  bannerColor,
  backgroundColor,
  onChangeBannerColor,
  onChangeBackgroundColor,
  bannerSwatches,
  backgroundSwatches,
  onChangeBannerSwatches,
  onChangeBackgroundSwatches,
  defaultOpen = true,
}: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const [picker, setPicker] = useState<Picker>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!picker) return
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setPicker(null)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPicker(null)
    }
    window.addEventListener("pointerdown", onPointerDown)
    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("pointerdown", onPointerDown)
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [picker])

  const togglePicker = (which: Exclude<Picker, null>) => setPicker((cur) => (cur === which ? null : which))

  if (!open) {
    return (
      <div className={SHELL}>
        <button
          type="button"
          aria-label="Show editing tools"
          aria-expanded={false}
          onClick={() => setOpen(true)}
          className={`${PILL} w-[50px] cursor-pointer justify-center ${CHEVRON}`}
        >
          <ArrowDown className="h-5 w-5 -rotate-90" />
        </button>
      </div>
    )
  }

  const isBanner = picker === "banner"

  return (
    <div ref={rootRef} className={SHELL}>
      {picker ? (
        <div className="absolute bottom-[calc(100%+12px)] left-0 w-[276px] lg:left-[150px]">
          <ColorPicker
            label={isBanner ? "Banner Color" : "Background Color"}
            valueHex={isBanner ? bannerColor : backgroundColor}
            onChangeHex={isBanner ? onChangeBannerColor : onChangeBackgroundColor}
            swatches={isBanner ? bannerSwatches : backgroundSwatches}
            onChangeSwatches={isBanner ? onChangeBannerSwatches : onChangeBackgroundSwatches}
            onRequestClose={() => setPicker(null)}
          />
        </div>
      ) : null}

      <div
        role="toolbar"
        aria-label="Portfolio editing tools"
        className={`${PILL} w-[374px] max-w-[calc(100vw-40px)] pl-[10px] pr-[15px]`}
      >
        <SecondaryButton
          onClick={onPublish}
          className="h-[30px] w-[149px] min-w-0 shrink cursor-pointer border-[#262626] bg-transparent text-[#262626]"
        >
          {publishLabel}
        </SecondaryButton>

        <button
          type="button"
          aria-label="Open preview"
          onClick={onOpenPreview}
          className="ml-[10px] flex h-[30px] w-[30px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#262626] [&_path]:stroke-[#262626]"
        >
          <OpenTabIcon className="h-4 w-4" />
        </button>

        <div className="ml-[30px] flex shrink-0 items-center gap-[5px]">
          <span aria-hidden="true" className="flex h-4 w-4 items-center justify-center">
            <BrushIcon className="h-4 w-4 text-[#A5A5A5] [&_path]:fill-none [&_path]:stroke-[#A5A5A5]" />
          </span>
          <button
            type="button"
            aria-label="Pick banner color"
            aria-expanded={picker === "banner"}
            onClick={() => togglePicker("banner")}
            className={SWATCH}
            style={{ backgroundColor: bannerColor }}
          />
          <button
            type="button"
            aria-label="Pick background color"
            aria-expanded={picker === "background"}
            onClick={() => togglePicker("background")}
            className={SWATCH}
            style={{ backgroundColor }}
          />
        </div>

        <button
          type="button"
          aria-label="Hide editing tools"
          aria-expanded
          onClick={() => {
            setPicker(null)
            setOpen(false)
          }}
          className={`ml-auto flex h-[30px] w-[20px] shrink-0 cursor-pointer items-center justify-center ${CHEVRON}`}
        >
          <ArrowDown className="h-5 w-5 rotate-90" />
        </button>
      </div>
    </div>
  )
}