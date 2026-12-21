"use client"

import { useRef, useState, type ReactNode } from "react"
import { Eye, EyeOff, Pencil, X } from "lucide-react"

type FieldProps = {
    children: ReactNode
    label: string
    editable: boolean
    visible?: boolean
    onVisibilityChange?: (visible: boolean) => void
    isDark?: boolean
    /**
     * edge: icons in reserved padding on the right (default)
     * inline: icons right after the text, taking space
     * trailing: icons float just right of the text and take no space
     */
    indicatorPlacement?: "edge" | "inline" | "trailing"
    /** Also reveal the indicators while an ancestor with `group/card` is hovered. */
    revealOnParentHover?: boolean
}

export function PortfolioField({ children, label, editable, visible = true, onVisibilityChange, isDark = false, indicatorPlacement = "edge", revealOnParentHover = false }: FieldProps) {
    const fieldRef = useRef<HTMLDivElement>(null)
    const indicatorTextClass = isDark ? "text-white/40" : "text-black/40"
    const editTextClass = isDark ? "text-white" : "text-black"
    const inline = indicatorPlacement === "inline"
    const trailing = indicatorPlacement === "trailing"
    const parentReveal = revealOnParentHover ? "group-hover/card:opacity-100 group-hover/card:pointer-events-auto" : ""
    if (!editable) return visible ? <>{children}</> : null

    // inline + leading: the field shrinks to its text instead of filling the row
    const fitToText = "min-w-0 [&_input]:!w-auto [&_input]:max-w-full [&_input]:[field-sizing:content]"

    const wrapperClass = inline
        ? "inline-flex max-w-full items-center gap-[6px]"
        : trailing
            ? "inline-flex max-w-full items-center"
            : `w-full ${onVisibilityChange ? "px-[48px]" : "px-[24px]"}`

    const indicatorsPosition = inline
        ? "relative flex shrink-0"
        : trailing
            // pl bridges the gap so hover isn't lost moving onto the icons
            ? "absolute left-full top-1/2 z-30 flex -translate-y-1/2 pl-[6px]"
            : "absolute right-0 top-1/2 z-30 flex -translate-y-1/2"

    return (
        <div ref={fieldRef} className={`group/field relative min-w-0 ${wrapperClass}`}>
            <div className={`${visible ? "" : "opacity-40"} ${inline || trailing ? fitToText : ""}`}>{children}</div>
            <div className={`${indicatorsPosition} items-center gap-[6px] opacity-0 pointer-events-none transition-opacity group-hover/field:opacity-100 group-hover/field:pointer-events-auto group-focus-within/field:opacity-100 group-focus-within/field:pointer-events-auto ${parentReveal}`}>
                <button type="button" aria-label={`Edit ${label}`} title={`Edit ${label}`} className={`flex h-[20px] w-[20px] items-center justify-center ${editTextClass} focus-visible:outline-2`} onClick={() => {
                    const input = fieldRef.current?.querySelector("input")
                    input?.focus()
                    input?.select()
                }}><Pencil size={16} strokeWidth={1.5} /></button>
                {onVisibilityChange && (
                    <button type="button" aria-label={`${visible ? "Hide" : "Show"} ${label} on portfolio`} title={`${visible ? "Hide" : "Show"} on portfolio`} aria-pressed={!visible} onClick={() => onVisibilityChange(!visible)} className={`flex h-[20px] w-[20px] items-center justify-center ${indicatorTextClass} focus-visible:outline-2`}>
                        {visible ? <Eye size={17} strokeWidth={1.5} /> : <EyeOff size={17} strokeWidth={1.5} />}
                    </button>
                )}
            </div>
        </div>
    )
}

export function PreviousVend({ value, editable, onChange, onDelete, textClassName = "text-[#262626]" }: {
    value: string
    editable: boolean
    onChange: (value: string) => void
    onDelete: () => void
    textClassName?: string
}) {
    const [editing, setEditing] = useState(false)
    const [draft, setDraft] = useState(value)
    const match = value.match(/^(.*?)\s+(\d{4})$/)
    const isDark = textClassName.includes("text-white")
    const secondaryTextClass = isDark ? "text-white/40" : "text-black/40"

    function save() {
        const next = draft.trim()
        if (next) onChange(next)
        setEditing(false)
    }

    return (
        <div className="group/vend relative flex w-full items-center justify-center">
            {editing ? (
                <input autoFocus aria-label="Previous vend" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => {
                    if (e.key === "Enter") { e.preventDefault(); save() }
                    if (e.key === "Escape") { e.preventDefault(); setEditing(false) }
                }} className={`w-full bg-transparent text-center text-[15px] outline-none border-b border-black/40 ${textClassName}`} />
            ) : (
                <span className="relative inline-block max-w-full">
                    {/* Name and year flow as one line of text, so the year follows the last word when it wraps */}
                    <span className={`block text-center text-[15px] leading-[140%] break-words ${textClassName}`}>
                        {match ? match[1] : value}
                        {match && (
                            <span className={`ml-[6px] whitespace-nowrap text-[12px] ${secondaryTextClass}`}>
                                {match[2]}
                            </span>
                        )}
                    </span>

                    {/* Hover controls float above the event, so they don't take any width */}
                    {editable && (
                        <span className="absolute bottom-full left-1/2 z-30 flex -translate-x-1/2 items-center gap-[6px] pb-[4px] opacity-0 pointer-events-none transition-opacity group-hover/vend:opacity-100 group-hover/vend:pointer-events-auto group-focus-within/vend:opacity-100 group-focus-within/vend:pointer-events-auto">
                            <button type="button" aria-label={`Edit ${value}`} onClick={() => { setDraft(value); setEditing(true) }} className={`flex h-[20px] w-[20px] items-center justify-center ${isDark ? "text-white" : "text-black"}`}>
                                <Pencil size={16} strokeWidth={1.5} />
                            </button>
                            <button type="button" aria-label={`Remove ${value}`} onClick={onDelete} className={`flex h-[20px] w-[20px] items-center justify-center rounded-full ${isDark ? "bg-white/40 text-black" : "bg-black/40 text-white"}`}>
                                <X size={15} strokeWidth={1.5} />
                            </button>
                        </span>
                    )}
                </span>
            )}
        </div>
    )
}