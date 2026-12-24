"use client"

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import Tag from "@/components/onboarding/Tag"
import DeleteIcon from "@/components/icons/DeleteIcon"
import PopoverArrow from "@/components/icons/PopoverArrow"
import PlusIcon from "@/components/icons/PlusIcon"
import useClickOutside from "@/components/hooks/useClickOutside"
import {
  MERCH_ROWS as ROWS,
  type MerchRow as Row,
  type MerchGroupKey as GroupKey,
  normalizeMerchLabel as normalize,
  keyifyMerchLabel as keyify,
  splitLowAccuracy,
  merchTagDisplay,
} from "@/lib/merchCategories"

const COMMON = [
  "Acrylic Charm",
  "Vinyl Sticker",
  "Stamp Rally",
  "Print",
  "Photocard",
  "Enamel Pin",
] as const

const MIN_TAG_ROOM = 70
const DROPDOWN_MAX_H = 480
const VIEWPORT_MARGIN = 16

// Counts wrapped rows by grouping children that share the same top position
function countRows(el: HTMLElement | null, skip?: HTMLElement | null) {
  if (!el) return 0
  const tops: number[] = []
  for (const child of Array.from(el.children) as HTMLElement[]) {
    if (child === skip || child.offsetParent === null) continue
    const top = child.offsetTop
    if (!tops.some((t) => Math.abs(t - top) < 4)) tops.push(top)
  }
  return tops.length
}

// True when the row limit is used up and the last row can't fit another tag
function rowsAreFull(el: HTMLElement | null, maxRows: number, skip?: HTMLElement | null) {
  if (!el) return false
  const chips = (Array.from(el.children) as HTMLElement[]).filter(
    (c) => c !== skip && c.offsetParent !== null,
  )
  if (!chips.length) return false

  const tops: number[] = []
  for (const c of chips) {
    if (!tops.some((t) => Math.abs(t - c.offsetTop) < 4)) tops.push(c.offsetTop)
  }
  if (tops.length < maxRows) return false

  // Space left on the last row
  const lastTop = Math.max(...tops)
  const gap = parseFloat(getComputedStyle(el).columnGap) || 0
  const used = chips
    .filter((c) => Math.abs(c.offsetTop - lastTop) < 4)
    .reduce((sum, c) => sum + c.offsetWidth + gap, 0)

  return el.clientWidth - used < MIN_TAG_ROOM
}

type Props = {
  maxTags?: number
  onMerchClick?: () => void

  value?: string[]
  onChange?: (next: string[]) => void

  layout?: "default" | "inlineLeft"
  isDarkBanner?: boolean

  singleLine?: boolean
  /** Wrap tags, but undo any add that would create more than this many rows */
  maxRows?: number
  tagClassName?: string
}

type Anchor = { left: number; top: number }

export default function MerchTagPicker({
  maxTags = 8,
  onMerchClick,
  value,
  onChange,
  layout = "default",
  isDarkBanner = false,
  singleLine = false,
  maxRows,
  tagClassName = "",
}: Props) {
  const [internalSelected, setInternalSelected] = useState<string[]>([])
  const selected = value ?? internalSelected

  const setSelected = (next: string[]) => {
    onChange?.(next)
    if (value === undefined) setInternalSelected(next)
  }

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")

  const wrapRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const plusBtnRef = useRef<HTMLButtonElement | null>(null)
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const [arrowX, setArrowX] = useState<number | null>(null)

  const dropdownRef = useRef<HTMLDivElement | null>(null)
  const [dropdownMaxH, setDropdownMaxH] = useState<number | null>(null)
  const [dropdownOffset, setDropdownOffset] = useState({ x: 0, y: 0 })
  const [dropdownAbove, setDropdownAbove] = useState(false)
  const rowRef = useRef<HTMLDivElement | null>(null)
  // Tag just added, so it can be undone if it doesn't fit on the line
  const pendingAddRef = useRef<string | null>(null)
  const [noRoom, setNoRoom] = useState(false)
  const [hint, setHint] = useState("")

  const limitReached = selected.length >= maxTags
  const selectedSet = useMemo(() => new Set(selected.map(keyify)), [selected])

  // Hide "+" when every allowed row is full
  const [rowsFull, setRowsFull] = useState(false)
  const canAdd = !limitReached && !rowsFull

  const selectedTagClassName = isDarkBanner
    ? `
    border-white/30
    text-white
    [&_span]:!text-white
    bg-[rgba(255,255,255,0.1)]
  `
    : `
    border-[#A5A5A5]/50
    text-[#262626]
    [&_span]:!text-[#262626]
  `

  const emptyMerchTagClassName = isDarkBanner
    ? `
    border-white/30
    text-white
    [&_span]:!text-white
    [&_svg]:text-white
    [&_path]:stroke-white
    bg-[rgba(255,255,255,0.1)]
  `
    : `
    border-[#A5A5A5]/50
    text-[#A5A5A5]
    [&_span]:!text-[#A5A5A5]
    [&_svg]:text-[#A5A5A5]
    [&_path]:stroke-[#A5A5A5]
  `

  useClickOutside(wrapRef, () => setOpen(false), { enabled: open, closeOnEsc: true })

  const visibleRows = useMemo(() => {
    const q = keyify(query)
    const out: Row[] = []
    let currentHeader: GroupKey | null = null
    let headerAdded = false

    for (const row of ROWS) {
      if (row.type === "header") {
        currentHeader = row.label
        headerAdded = false
        continue
      }

      if (selectedSet.has(keyify(row.label))) continue
      if (q && !keyify(row.label).includes(q)) continue

      if (!headerAdded && currentHeader) {
        out.push({ type: "header", label: currentHeader })
        headerAdded = true
      }

      out.push(row)
    }

    return out
  }, [query, selectedSet])

  // Common picks: hide ones already added, and filter by the search like the rest
  const visibleCommon = useMemo(() => {
    const q = keyify(query)
    return COMMON.filter((label) => {
      const k = keyify(label)
      if (selectedSet.has(k)) return false
      return !q || k.includes(q)
    })
  }, [query, selectedSet])

  const hasMatches = visibleCommon.length > 0 || visibleRows.some((r) => r.type === "item")

  const addTag = (raw: string) => {
    const label = normalize(raw)
    if (!label) return
    const k = keyify(label)
    if (selectedSet.has(k)) return
    if (selected.length >= maxTags) return
    setSelected([...selected, label])
    if (singleLine || maxRows) pendingAddRef.current = label
  }

  const removeTag = (label: string) => {
    const k = keyify(label)
    setSelected(selected.filter((t) => keyify(t) !== k))
  }

  const pickOption = (label: string) => {
    addTag(label)
    setQuery("")
    setOpen(false)
  }

  const onEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return
    e.preventDefault()
    if (selected.length >= maxTags) return

    const q = normalize(query)
    if (!q) return

    const exact = ROWS.find((r) => r.type === "item" && keyify(r.label) === keyify(q)) as
      | Extract<Row, { type: "item" }>
      | undefined

    if (exact) {
      pickOption(exact.label)
      return
    }

    addTag(q)
    setQuery("")
    setOpen(false)
  }

  const renderOption = (label: string, key: string) => {
    const { base, isLow } = splitLowAccuracy(label)
    return (
      <button
        key={key}
        type="button"
        onClick={() => pickOption(label)}
        className="w-full flex items-center justify-between gap-[10px] text-left px-[8px] py-[8px] rounded-[8px] hover:bg-[#F7F7F7]"
      >
        <span className="font-inter text-[14px] leading-[140%] text-[#262626]">{base}</span>
        {isLow ? (
          <span className="font-inter font-normal text-[9px] leading-[100%] text-[#A5A5A5] whitespace-nowrap">
            Low Accuracy
          </span>
        ) : null}
      </button>
    )
  }

  const groupHeaderClass = "px-[8px] pt-[10px] pb-[6px] font-inter font-normal text-[12px] leading-[140%] text-[#A5A5A5]"

  const Dropdown =
    open && canAdd ? (
      <div
        ref={dropdownRef}
        data-merch-dropdown
        className="relative z-[70] flex w-[276px] flex-col rounded-[15px] bg-white p-[10px] shadow-[5px_5px_25px_rgba(0,0,0,0.05)]"
        style={{ maxHeight: dropdownMaxH ?? DROPDOWN_MAX_H, transform: "translate(" + dropdownOffset.x + "px, " + dropdownOffset.y + "px)" }}
      >
        <div
          className={"absolute left-1/2 -translate-x-1/2 z-[80] pointer-events-none " + (dropdownAbove ? "bottom-[-6px] rotate-180" : "top-[-6px]")}
          style={arrowX !== null ? { left: arrowX } : undefined}
        >
          <PopoverArrow className="w-[27px] h-[8px] block" />
        </div>

        {/* Search stays pinned at the top */}
        <div
          className="w-full shrink-0 flex items-center px-[10px] py-[10px] border !border-[#A5A5A5]/50 rounded-[10px] bg-white gap-[8px]"
          onClick={() => requestAnimationFrame(() => inputRef.current?.focus())}
        >
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onEnter}
            placeholder="Select or type a category"
            className="flex-1 bg-transparent outline-none font-inter font-normal text-[14px] leading-[140%] text-[#262626] placeholder:text-[#A5A5A5]"
          />
        </div>

        {/* Everything below scrolls inside the capped height */}
        <div className="mt-[4px] min-h-0 flex-1 overflow-y-auto pr-[4px]">
          {!hasMatches ? (
            <button
              type="button"
              onClick={() => {
                addTag(query)
                setQuery("")
                setOpen(false)
              }}
              className="w-full text-left px-[8px] py-[8px] rounded-[8px] hover:bg-[#F7F7F7] font-inter text-[14px] leading-[140%] text-[#262626]"
            >
              Add “{normalize(query) || "New category"}”
            </button>
          ) : (
            <div className="flex flex-col">
              {visibleCommon.length > 0 ? (
                <>
                  <div className={groupHeaderClass}>COMMONLY SELECTED</div>
                  {visibleCommon.map((label) => renderOption(label, `c-${label}`))}
                </>
              ) : null}

              {visibleRows.map((row, idx) =>
                row.type === "header" ? (
                  <div key={`h-${row.label}-${idx}`} className={groupHeaderClass}>
                    {row.label}
                  </div>
                ) : (
                  renderOption(row.label, `i-${row.label}-${idx}`)
                ),
              )}
            </div>
          )}
        </div>
      </div>
    ) : null

  const measureAnchor = (): Anchor | null => {
    const wrap = wrapRef.current
    const btn = plusBtnRef.current
    if (!wrap || !btn) return null

    const wrapRect = wrap.getBoundingClientRect()
    const btnRect = btn.getBoundingClientRect()

    const left = btnRect.left - wrapRect.left + btnRect.width / 2
    const top = btnRect.bottom - wrapRect.top + 10
    return { left, top }
  }

  const openDropdownInlineLeft = () => {
    const nextAnchor = measureAnchor()
    if (!nextAnchor) {
      setAnchor(null)
      setOpen(true)
      requestAnimationFrame(() => inputRef.current?.focus())
      return
    }
    setAnchor(nextAnchor)
    setOpen(true)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const closeDropdownInlineLeft = () => {
    setOpen(false)
    setAnchor(null)
  }

  useEffect(() => {
    if (layout !== "inlineLeft") return
    if (!open) return

    const onResize = () => {
      const next = measureAnchor()
      if (next) setAnchor(next)
    }

    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, open])

  // A new tag that breaks the line or row limit gets undone
  useLayoutEffect(() => {
    const label = pendingAddRef.current
    pendingAddRef.current = null
    const row = rowRef.current
    if (!label || !row) return

    const tooWide = singleLine && row.scrollWidth > row.clientWidth + 1
    const tooTall = !!maxRows && countRows(row, plusBtnRef.current) > maxRows
    if (!tooWide && !tooTall) return

    setSelected(selected.filter((t) => keyify(t) !== keyify(label)))
    setHint(`No room for “${merchTagDisplay(label)}”. Remove a tag to add it.`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected])

  // Disable "+" when the space after it is too small for another tag
  useLayoutEffect(() => {
    const row = rowRef.current
    if (!singleLine || !row) {
      setNoRoom(false)
      return
    }

    const measure = () => {
      const plus = plusBtnRef.current
      if (!plus) return
      const free = row.getBoundingClientRect().right - plus.getBoundingClientRect().right
      setNoRoom(free < MIN_TAG_ROOM)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    return () => observer.disconnect()
  }, [singleLine, selected])

  // Close the dropdown if the line fills up while it's open
  useEffect(() => {
    if ((noRoom || rowsFull) && open) {
      setOpen(false)
      setAnchor(null)
    }
  }, [noRoom, rowsFull, open])

  useLayoutEffect(() => {
    const row = rowRef.current
    if (!maxRows || !row) {
      setRowsFull(false)
      return
    }
    // The inline "+" is skipped so hiding it doesn't change the result
    const measure = () => setRowsFull(rowsAreFull(row, maxRows, plusBtnRef.current))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    return () => observer.disconnect()
  }, [maxRows, selected])

  // Hide the "no room" message after a few seconds
  useEffect(() => {
    if (!hint) return
    const t = setTimeout(() => setHint(""), 3000)
    return () => clearTimeout(t)
  }, [hint])

  // Flip above the trigger when needed, and keep both axes inside the viewport.
  useLayoutEffect(() => {
    if (!open) return
    const measure = () => {
      const el = dropdownRef.current
      const trigger = plusBtnRef.current
      if (!el || !trigger) return
      const rect = el.getBoundingClientRect()
      const button = trigger.getBoundingClientRect()
      const gap = 10
      const below = Math.max(0, window.innerHeight - button.bottom - gap - VIEWPORT_MARGIN)
      const above = Math.max(0, button.top - gap - VIEWPORT_MARGIN)
      const flip = below < 160 && above > below
      const cap = Math.min(DROPDOWN_MAX_H, flip ? above : below)
      const height = Math.min(rect.height, cap)
      const targetTop = flip ? button.top - gap - height : button.bottom + gap
      const targetLeft = Math.max(VIEWPORT_MARGIN, Math.min(
        button.left + button.width / 2 - rect.width / 2,
        window.innerWidth - VIEWPORT_MARGIN - rect.width,
      ))
      const next = {
        x: targetLeft - (rect.left - dropdownOffset.x),
        y: targetTop - (rect.top - dropdownOffset.y),
      }
      setDropdownAbove(flip)
      setDropdownMaxH(cap)
      setArrowX(Math.max(14, Math.min(rect.width - 14, button.left + button.width / 2 - targetLeft)))
      setDropdownOffset((current) =>
        Math.abs(current.x - next.x) < 0.5 && Math.abs(current.y - next.y) < 0.5 ? current : next,
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (dropdownRef.current) observer.observe(dropdownRef.current)
    window.addEventListener("resize", measure)
    window.addEventListener("scroll", measure, true)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", measure)
      window.removeEventListener("scroll", measure, true)
    }
  }, [open, anchor, selected.length, dropdownOffset.x, dropdownOffset.y, dropdownMaxH])

  if (layout === "inlineLeft") {
    const TagChip = (label: string) => (
      <div key={label} className="relative group flex shrink-0">
        <Tag label={merchTagDisplay(label)} className={`${selectedTagClassName} ${tagClassName}`} />
        <button
          type="button"
          aria-label={`Remove ${merchTagDisplay(label)}`}
          onClick={() => removeTag(label)}
          className="
            absolute
            right-[-5.25px] top-1/2 -translate-y-1/2
            w-[17.25px] h-[17.25px]
            flex items-center justify-center
            bg-[#A5A5A5]
            rounded-full
            opacity-0 transition-opacity
            group-hover:opacity-100
            z-10
            [&_path]:stroke-[#FFFFFF]
            [&_path]:fill-[#FFFFFF]
          "
        >
          <DeleteIcon className="w-[13.42px] h-[13.42px] cursor-pointer" />
        </button>
      </div>
    )

    const PlusTrigger = canAdd ? (
      <button
        ref={plusBtnRef}
        type="button"
        disabled={noRoom}
        title={noRoom ? "No room for more tags. Remove one to add another." : undefined}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (noRoom) return

          if (open) {
            closeDropdownInlineLeft()
            return
          }

          onMerchClick?.()
          openDropdownInlineLeft()
        }}
        className="shrink-0 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:opacity-40"
        aria-label={noRoom ? "No room for more merch tags" : "Add merch tags"}
      >
        {selected.length === 0 ? (
          <Tag label="Merch" showPlus className={emptyMerchTagClassName} />
        ) : (
          <div
            className="
              w-[24px] h-[24px]
              flex items-center justify-center
              p-[4px]
              rounded-full
              border !border-[#A5A5A5]/50
              bg-[rgba(255,255,255,0.1)]
              [&_path]:stroke-[#A5A5A5]
            "
          >
            <PlusIcon />
          </div>
        )}
      </button>
    ) : null

    return (
      <div className="w-full">
        <div ref={wrapRef} className="relative w-full">
          <div
            ref={rowRef}
            className={`flex w-full flex-row items-center gap-[10px] ${singleLine ? "flex-nowrap overflow-hidden" : "flex-wrap"
              }`}
          >
            {selected.map((label) => TagChip(label))}
            {PlusTrigger}
          </div>

          {hint ? (
            <p
              role="status"
              className={`absolute left-0 top-full m-0 mt-[4px] whitespace-nowrap font-inter text-[12px] ${isDarkBanner ? "text-white/60" : "text-[#A5A5A5]"
                }`}
            >
              {hint}
            </p>
          ) : null}

          {open && !limitReached && anchor ? (
            <div
              className="absolute z-[70]"
              style={{
                left: anchor.left,
                top: anchor.top,
                transform: "translateX(-50%)",
              }}
            >
              {Dropdown}
            </div>
          ) : null}


        </div>
      </div>
    )
  }

  const PlusDefault = canAdd ? (
    <button
      ref={plusBtnRef}
      type="button"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (open) {
          setOpen(false)
          return
        }
        // Point the dropdown arrow at the "+"
        const wrap = wrapRef.current
        const btn = plusBtnRef.current
        if (wrap && btn) {
          const w = wrap.getBoundingClientRect()
          const b = btn.getBoundingClientRect()
          setArrowX(b.left - w.left + b.width / 2)
        }
        onMerchClick?.()
        setOpen(true)
        requestAnimationFrame(() => inputRef.current?.focus())
      }}
      className="shrink-0 hover:opacity-90"
      aria-label="Add merch tags"
    >
      {selected.length === 0 ? (
        <Tag label="Merch" showPlus className={emptyMerchTagClassName} />
      ) : (
        <div
          className="
          w-[24px] h-[24px]
          flex items-center justify-center
          p-[4px]
          rounded-full
          border !border-[#A5A5A5]/50
          bg-[rgba(255,255,255,0.1)]
          [&_path]:stroke-[#A5A5A5]
          cursor-pointer
        "
        >
          <PlusIcon />
        </div>
      )}
    </button>
  ) : null

  return (
    <div ref={wrapRef} className="relative w-[276px] flex flex-col items-center gap-[12px]">
      <div
        ref={rowRef}
        className="w-[276px] flex flex-row flex-wrap justify-center items-center content-center gap-[10px]"
      >
        {selected.map((label) => (
          <div key={label} className="relative group flex">
            <Tag label={merchTagDisplay(label)} className={`${selectedTagClassName} ${tagClassName}`} />
            <button
              type="button"
              aria-label={`Remove ${merchTagDisplay(label)}`}
              onClick={() => removeTag(label)}
              className="
              absolute
              right-[-5.25px] top-1/2 -translate-y-1/2
              w-[17.25px] h-[17.25px]
              flex items-center justify-center
              bg-[#A5A5A5]
              rounded-full
              opacity-0 transition-opacity
              group-hover:opacity-100
              z-10
              [&_path]:stroke-[#FFFFFF]
              [&_path]:fill-[#FFFFFF]
            "
            >
              <DeleteIcon className="w-[13.42px] h-[13.42px] cursor-pointer" />
            </button>
          </div>
        ))}

        {PlusDefault}
      </div>

      {hint ? (
        <p role="status" className={`m-0 text-center font-inter text-[12px] ${isDarkBanner ? "text-white/60" : "text-[#A5A5A5]"}`}>
          {hint}
        </p>
      ) : null}

      {open && canAdd ? (
        <div className="absolute left-1/2 top-full z-[70] mt-[10px] -translate-x-1/2">{Dropdown}</div>
      ) : null}
    </div>
  )
}