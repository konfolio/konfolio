"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import ArrowLeft from "@/components/icons/ArrowLeft"
import ArrowDown from "@/components/icons/ArrowDown"
import PrimaryButton from "@/components/buttons/PrimaryButton"
import Tag from "@/components/onboarding/Tag"
import DeleteIcon from "@/components/icons/DeleteIcon"
import { useOnboardingDraft } from "@/stores/onboardingDraft"
import {
  MERCH_ROWS as ROWS,
  type MerchRow as Row,
  type MerchGroupKey as GroupKey,
  normalizeMerchLabel as normalize,
  keyifyMerchLabel as keyify,
  splitLowAccuracy,
  merchTagDisplay,
} from "@/lib/merchCategories"

type Props = {
  backHref: string
  nextHref: string
  businessName?: string // optional fallback
  maxTags?: number
}

const COMMON = [
  "Acrylic Charm",
  "Vinyl Sticker",
  "Stamp Rally",
  "Print",
  "Photocard",
  "Enamel Pin",
] as const

export default function MerchTypeCard({
  backHref,
  nextHref,
  businessName = "",
  maxTags = 8,
}: Props) {
  // Store business name always wins (prevents org name leak)
  const storeBusinessName = useOnboardingDraft((s) => s.businessName)

  // Zustand state
  const selected = useOnboardingDraft((s) => s.merchTags)
  const setMerchTags = useOnboardingDraft((s) => s.setMerchTags)

  // local UI state
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const headerName = (storeBusinessName || businessName || "").trim()
  const title = headerName ? `Tell us more about ${headerName}` : "Tell us more about your merchandise"

  const limitReached = selected.length >= maxTags
  const canContinue = selected.length > 0

  const selectedSet = useMemo(() => new Set(selected.map(keyify)), [selected])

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

  function addTag(raw: string) {
    const label = normalize(raw)
    if (!label) return

    const current = useOnboardingDraft.getState().merchTags
    const currentSet = new Set(current.map(keyify))
    const k = keyify(label)

    if (currentSet.has(k)) return
    if (current.length >= maxTags) return

    setMerchTags([...current, label])
  }

  function removeTag(label: string) {
    const k = keyify(label)
    const current = useOnboardingDraft.getState().merchTags
    setMerchTags(current.filter((t) => keyify(t) !== k))
  }

  function pickOption(label: string) {
    addTag(label)
    setQuery("")
    setOpen(false)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  function onEnter(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return
    e.preventDefault()
    if (limitReached) return

    const q = normalize(query)
    if (!q) return

    const exact = ROWS.find(
      (r) => r.type === "item" && keyify(r.label) === keyify(q)
    ) as Extract<Row, { type: "item" }> | undefined

    if (exact) {
      pickOption(exact.label)
      return
    }

    addTag(q)
    setQuery("")
    setOpen(false)
  }

  useEffect(() => {
    function onDocDown(e: MouseEvent) {
      if (!wrapRef.current) return
      if (!wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", onDocDown)
    document.addEventListener("keydown", onEsc)
    return () => {
      document.removeEventListener("mousedown", onDocDown)
      document.removeEventListener("keydown", onEsc)
    }
  }, [])

  return (
    <div
      className="
        relative
        w-[914px] h-[630px]
        flex flex-col justify-between items-center
        px-[45px] py-[50px]
        bg-white rounded-[15px]
        shadow-[8px_8px_50px_rgba(0,0,0,0.05)]
        max-w-[calc(100vw-40px)]
      "
    >
      {/* Header */}
      <div className="relative w-full flex items-center justify-center">
        <ArrowLeft
          href={backHref}
          className="absolute left-0 w-[40px] h-[40px] flex items-center justify-center"
        />
        <p className="m-0 font-inter font-normal text-[25px] leading-[30px] text-black text-center">
          {title}
        </p>
      </div>

      {/* Frame */}
      <div className="w-[526px] h-[356px] flex flex-col items-center gap-[70px]">
        {/* Add Tag Field */}
        <div className="w-[526px] h-[177px] flex flex-col items-center gap-[20px]">
          {/* Input */}
          <div
            className="w-[397px] h-[70px] flex flex-col items-start gap-[8px]"
            ref={wrapRef}
          >
            <p className="m-0 w-full font-inter font-normal text-[16px] leading-[140%] text-[#1E1E1E]">
              Merchandise Category
            </p>

            <div className="relative w-[397px] h-[40px]">
              <div
                className={`
                  w-full h-full flex items-center px-[10px] py-[12px]
                  border border-[#A5A5A5]/50 rounded-[8px] bg-white gap-[10px]
                  ${limitReached ? "opacity-60" : ""}
                `}
                onClick={() => {
                  if (limitReached) return
                  setOpen(true)
                  requestAnimationFrame(() => inputRef.current?.focus())
                }}
              >
                <input
                  ref={inputRef}
                  value={query}
                  disabled={limitReached}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setOpen(true)
                  }}
                  onFocus={() => !limitReached && setOpen(true)}
                  onKeyDown={onEnter}
                  placeholder="Select or type a category"
                  className="flex-1 bg-transparent outline-none font-inter text-[14px] leading-[140%]"
                />

                <button
                  type="button"
                  disabled={limitReached}
                  onClick={(e) => {
                    e.stopPropagation()
                    if (limitReached) return
                    setOpen((v) => !v)
                  }}
                  className="w-[16px] h-[16px] flex items-center justify-center text-[#A5A5A5]"
                >
                  <ArrowDown />
                </button>
              </div>

              {/* Dropdown */}
              {open && !limitReached && (
                <div className="absolute left-0 top-[44px] w-[397px] bg-white border border-[#A5A5A5]/50 rounded-[8px] px-[10px] py-[10px] z-50">
                  <div className="max-h-[260px] overflow-y-auto pr-[4px]">
                    {visibleRows.filter((r) => r.type === "item").length === 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          addTag(query)
                          setQuery("")
                          setOpen(false)
                        }}
                        className="w-full text-left px-[8px] py-[8px] rounded-[6px] hover:bg-[#F7F7F7]"
                      >
                        Add “{normalize(query) || "New category"}”
                      </button>
                    ) : (
                      <div className="flex flex-col">
                        {visibleRows.map((row, idx) => {
                          if (row.type === "header") {
                            return (
                              <div
                                key={`h-${row.label}-${idx}`}
                                className="px-[8px] pt-[10px] pb-[6px] text-[12px] text-[#A5A5A5]"
                              >
                                {row.label}
                              </div>
                            )
                          }

                          const { base, isLow } = splitLowAccuracy(row.label)

                          return (
                            <button
                              key={`i-${row.label}-${idx}`}
                              type="button"
                              onClick={() => pickOption(row.label)}
                              className="w-full flex items-center justify-between px-[8px] py-[8px] rounded-[6px] hover:bg-[#F7F7F7]"
                            >
                              <span>{base}</span>
                              {isLow && (
                                <span className="text-[9px] text-[#A5A5A5]">
                                  Low Accuracy
                                </span>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Common */}
          <div className="w-[526px] h-[87px] flex flex-col items-center gap-[15px]">
            <p className="m-0 text-[14px] text-[#A5A5A5]">Commonly Selected</p>
            <div className="flex flex-wrap justify-center gap-[10px]">
              {COMMON.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => addTag(label)}
                  className={limitReached ? "pointer-events-none opacity-50" : ""}
                >
                  <Tag label={label} showPlus />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Your Merchandise */}
        <div className="w-[526px] h-[109px] flex flex-col items-center gap-[15px]">
          <p className="m-0 text-[14px] text-[#A5A5A5]">Your Merchandise</p>

          <div className="flex flex-wrap justify-center gap-[10px]">
            {selected.length === 0 ? (
              <p className="text-[12px] text-[#A5A5A5]">
                Add at least 1 category above
              </p>
            ) : (
              selected.map((label) => (
                <div
                  key={label}
                  className="group relative inline-flex items-center"
                >
                  <Tag label={merchTagDisplay(label)} />

                  {/* Hover Delete Button */}
                  <button
                    type="button"
                    onClick={() => removeTag(label)}
                    aria-label={`Remove ${merchTagDisplay(label)}`}
                    className="
                      absolute
                      right-[-5.25px]
                      top-1/2
                      -translate-y-1/2
                      w-[17.25px]
                      h-[17.25px]
                      flex
                      items-center
                      justify-center
                      rounded-full
                      bg-[#A5A5A5]
                      z-[1]

                      opacity-0
                      group-hover:opacity-100
                      transition-opacity
                      duration-150
                    "
                  >
                    <span className="w-[13.42px] h-[13.42px] flex items-center justify-center">
                      <DeleteIcon className="[&_path]:stroke-white [&_path]:fill-[#262626]" />
                    </span>
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Limit */}
          <div className="h-[9px]">
            {limitReached && (
              <p className="text-[12px] text-[#FF4603]">Limit Reached</p>
            )}
          </div>
        </div>
      </div>

      <PrimaryButton
        href={canContinue ? nextHref : "#"}
        className={!canContinue ? "pointer-events-none opacity-40" : ""}
      >
        Next
      </PrimaryButton>
    </div>
  )
}
