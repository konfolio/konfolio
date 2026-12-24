"use client"

import * as React from "react"
import EyeIcon from "@/components/icons/EyeIcon"

const ThinEyeIcon = ({ className }: { className?: string }) => (
  <EyeIcon className={className} strokeWidth={1} absoluteStrokeWidth />
)

export type PortfolioMoreAction =
  | "editName"
  | "linkAccessOnly"
  | "duplicate"
  | "editUrl"
  | "export"
  | "delete"

type IconComponent = React.ComponentType<{ className?: string }>

type Props = {
  open: boolean
  onClose: () => void
  onAction?: (action: PortfolioMoreAction) => void
  exploreEnabled: boolean

  icons: {
    editName: IconComponent
    linkAccessOnly: IconComponent
    duplicate: IconComponent
    editUrl: IconComponent
    export: IconComponent
    delete: IconComponent
  }

  /** No longer used; kept so existing callers don't break */
  figmaOffset?: { rightPx: number; topPx: number }
}

const GAP = 8 // space between the button and the menu
const VIEWPORT_MARGIN = 12 // closest the menu gets to the window edge

export default function PortfolioMoreMenu({
  open,
  onClose,
  onAction,
  exploreEnabled,
  icons,
}: Props) {
  const rootRef = React.useRef<HTMLDivElement | null>(null)
  const [placement, setPlacement] = React.useState<"below" | "above">("below")
  const [shiftX, setShiftX] = React.useState(0)

  React.useEffect(() => {
    if (!open) return

    function onPointerDown(e: PointerEvent) {
      const el = rootRef.current
      if (!el) return
      if (el.contains(e.target as Node)) return
      onClose()
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose()
    }

    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)

    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [open, onClose])

  // Keep the menu inside the window: open upward if there's no room below,
  // and nudge it right if it would run off the left edge
  React.useLayoutEffect(() => {
    if (!open) {
      setPlacement("below")
      setShiftX(0)
      return
    }

    const place = () => {
      const el = rootRef.current
      const anchor = el?.offsetParent as HTMLElement | null // the element the menu is positioned against
      if (!el || !anchor) return

      const a = anchor.getBoundingClientRect()
      const menuH = el.offsetHeight
      const menuW = el.offsetWidth

      const spaceBelow = window.innerHeight - a.bottom - VIEWPORT_MARGIN
      const spaceAbove = a.top - VIEWPORT_MARGIN
      const fitsBelow = spaceBelow >= menuH + GAP
      setPlacement(!fitsBelow && spaceAbove > spaceBelow ? "above" : "below")

      // The menu is right-aligned to the anchor, so its left edge is a.right - menuW
      const left = a.right - menuW
      setShiftX(left < VIEWPORT_MARGIN ? VIEWPORT_MARGIN - left : 0)
    }

    place()
    window.addEventListener("resize", place)
    window.addEventListener("scroll", place, true)
    return () => {
      window.removeEventListener("resize", place)
      window.removeEventListener("scroll", place, true)
    }
  }, [open])

  if (!open) return null

  const linkAccessLabel = exploreEnabled ? "Link Access Only" : "Public View"

  return (
    <div
      ref={rootRef}
      className={[
        "absolute right-0 z-50",
        placement === "above" ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]",
      ].join(" ")}
      style={shiftX ? { transform: `translateX(${shiftX}px)` } : undefined}
    >
      <div
        role="menu"
        aria-label="Portfolio more menu"
        className={[
          "relative w-[200px] h-[250px]",
          "flex flex-col items-center",
          "p-[10px] gap-[5px]",
          "bg-white rounded-[15px]",
          "shadow-[2px_2px_10px_rgba(0,0,0,0.1)]",
        ].join(" ")}
      >
        <MenuItem
          label="Edit Name"
          Icon={icons.editName}
          variant="default"
          onClick={() => {
            onClose()
            onAction?.("editName")
          }}
        />

        <MenuItem
          label={linkAccessLabel}
          Icon={ThinEyeIcon}
          variant="default"
          onClick={() => {
            onClose()
            onAction?.("linkAccessOnly")
          }}
        />

        <MenuItem
          label="Duplicate"
          Icon={icons.duplicate}
          variant="default"
          onClick={() => {
            onClose()
            onAction?.("duplicate")
          }}
        />

        <Divider />

        <MenuItem
          label="Edit URL"
          Icon={icons.editUrl}
          variant="default"
          onClick={() => {
            onClose()
            onAction?.("editUrl")
          }}
        />

        <MenuItem
          label="Export"
          Icon={icons.export}
          variant="default"
          onClick={() => {
            onClose()
            onAction?.("export")
          }}
        />

        <MenuItem
          label="Delete"
          Icon={icons.delete}
          variant="danger"
          onClick={() => {
            onClose()
            onAction?.("delete")
          }}
        />
      </div>
    </div>
  )
}

function MenuItem({
  label,
  Icon,
  variant,
  onClick,
}: {
  label: string
  Icon: IconComponent
  variant: "default" | "danger"
  onClick: () => void
}) {
  const isDanger = variant === "danger"

  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={[
        "flex flex-row items-center",
        "px-[10px] py-0 gap-[10px]",
        "w-[180px] h-[30px] rounded-[10px]",
        "cursor-pointer",
      ].join(" ")}
    >
      <div className="flex flex-row items-center px-0 py-[2px] gap-[10px] w-[160px] h-[18px]">
        <span
          className={[
            "w-[14px] h-[14px] inline-flex items-center justify-center",
            isDanger ? "text-[#FF4603]" : "text-[#A5A5A5]",
          ].join(" ")}
          aria-hidden="true"
        >
          <Icon className="w-[14px] h-[14px]" />
        </span>

        <span
          className={[
            "flex-1 h-[18px] flex items-center",
            "font-normal text-[14px] leading-[130%]",
            isDanger ? "text-[#FF4603]" : "text-[#262626]",
          ].join(" ")}
        >
          {label}
        </span>
      </div>
    </button>
  )
}

function Divider() {
  return (
    <div className="flex flex-row items-center justify-center w-[180px] h-[20px] rounded-[10px] py-[10px]">
      <div className="w-[160px] h-0 border-t border-t-[#E9E9E9]" />
    </div>
  )
}