"use client"

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react"

import ArrowLeft from "@/components/icons/ArrowLeft"
import ArrowDown from "@/components/icons/ArrowDown"
import ImageIcon from "@/components/icons/ImageIcon"
import PencilIcon from "@/components/icons/PencilIcon"
import LocationIcon from "@/components/icons/LocationIcon"
import HomeIcon from "@/components/icons/HomeIcon"
import ShopIcon from "@/components/icons/ShopIcon"
import InstagramIcon from "@/components/icons/InstagramIcon"
import XIcon from "@/components/icons/XIcon"
import FacebookIcon from "@/components/icons/FacebookIcon"
import TumblrIcon from "@/components/icons/TumblrIcon"
import PixivIcon from "@/components/icons/PixivIcon"
import BlueskyIcon from "@/components/icons/BlueskyIcon"

import { PortfolioField, PreviousVend } from "@/components/my-portfolios/PortfolioEditingIndicators"
import LinkPicker, { type LinkPickerValue } from "@/components/my-portfolios/LinkPicker"
import MerchTagPicker from "@/components/my-portfolios/MerchTagPicker"
import SharedEditToolbar from "@/components/my-portfolios/shared/SharedEditToolbar"
import { parseEventLine } from "@/lib/previousVends"

type Props = {
  publicEmailSlot?: import("react").ReactNode
  showLocation?: boolean
  showEmail?: boolean
  onChangeShowLocation?: (visible: boolean) => void
  onChangeShowEmail?: (visible: boolean) => void
  editable?: boolean
  /** Mobile: show a collapsed bar with a toggle. If false, mobile profile is always expanded. */
  mobileCollapsed?: boolean
  mobileExpanded?: boolean
  onToggleMobile?: () => void

  backgroundIsDark?: boolean

  previousVends?: string[]
  previousVendsLabel?: string
  onChangePreviousVends?: (next: string[]) => void

  backHref: string
  onBack?: () => void

  bannerColor?: string
  backgroundColor?: string
  onChangeBannerColor?: (hex: string) => void
  onChangeBackgroundColor?: (hex: string) => void

  bannerSwatches?: string[]
  backgroundSwatches?: string[]
  onChangeBannerSwatches?: (next: string[]) => void
  onChangeBackgroundSwatches?: (next: string[]) => void

  profileImageUrl?: string
  onChangeProfileImage?: (file: File, objectUrl: string) => void

  businessName?: string
  onChangeBusinessName?: (val: string) => void
  displayName?: string
  onChangeDisplayName?: (val: string) => void
  locationText?: string
  email?: string
  onChangeLocationText?: (val: string) => void
  onChangeEmail?: (val: string) => void

  showAddLink?: boolean
  onAddLinkClick?: () => void
  linksValue?: LinkPickerValue
  onChangeLinks?: (next: LinkPickerValue) => void

  merchTags?: string[]
  onChangeMerchTags?: (next: string[]) => void
  onMerchClick?: () => void

  publishLabel?: string
  onPublish?: () => void
  onOpenPreview?: () => void

  onSocialLinkClick?: (link: { key?: string; label?: string; url?: string }) => void

  /** "half" sits beside a second profile (shared template) */
  layout?: "full" | "half"
  /** Only one profile should render the edit toolbar */
  showToolbar?: boolean
  /** Laptop back arrow (full layout only) */
  showBack?: boolean
  /** Screen-reader label, e.g. "Person 1" */
  personLabel?: string
}

const BUSINESS_PLACEHOLDER = "Business Name"
const NAME_PLACEHOLDER = "Your Name"
const LOCATION_PLACEHOLDER = "City, State"
const EMAIL_PLACEHOLDER = "myemailaddress@konfolio.com"
const MAX_VENDS = 4
const MAX_TAGS = 8
const PUBLISHED_TAG_SIZE = "!px-[20px] border-[#A5A5A5]/50 [&_span]:!text-[14px] [&_span]:!leading-[140%]"

// Stable defaults: inline `[]` defaults re-trigger the sync effects every render
const EMPTY: string[] = []

function safeStr(x: unknown) {
  return String(x ?? "").trim()
}

function normalizeUrl(raw: string) {
  const v = safeStr(raw)
  if (!v) return ""
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

function isDarkHexColor(hex: string) {
  const c = safeStr(hex).replace("#", "")
  if (!/^[0-9A-Fa-f]{6}$/.test(c)) return false
  const r = parseInt(c.slice(0, 2), 16)
  const g = parseInt(c.slice(2, 4), 16)
  const b = parseInt(c.slice(4, 6), 16)
  return (r * 299 + g * 587 + b * 114) / 1000 < 150
}

function getActiveLinkUrls(value: LinkPickerValue | undefined) {
  const v = value as { activeKeys?: string[]; linksByKey?: Record<string, string> } | undefined
  if (!v) return []
  const keys = Array.isArray(v.activeKeys) ? v.activeKeys : []
  const byKey = v.linksByKey && typeof v.linksByKey === "object" ? v.linksByKey : {}
  return keys.map((key) => ({ key, url: normalizeUrl(byKey[key] ?? "") })).filter((x) => Boolean(x.url))
}

const LINK_LABELS: Record<string, string> = {
  website: "Website", shop: "Shop", instagram: "Instagram", x: "X",
  facebook: "Facebook", tumblr: "Tumblr", pixiv: "Pixiv", bluesky: "Bluesky",
}

function IconForKey({ k, className = "h-[24px] w-[24px]" }: { k: string; className?: string }) {
  if (k === "shop") return <ShopIcon className={className} />
  if (k === "instagram") return <InstagramIcon className={className} />
  if (k === "x") return <XIcon className={className} />
  if (k === "facebook") return <FacebookIcon className={className} />
  if (k === "tumblr") return <TumblrIcon className={className} />
  if (k === "pixiv") return <PixivIcon className={className} />
  if (k === "bluesky") return <BlueskyIcon className={className} />
  return <HomeIcon className={className} />
}

type ThumbProps = {
  src: string
  editable: boolean
  bannerIsDark: boolean
  onPick: () => void
  onDrop: (e: React.DragEvent) => void
  onDragOver: (e: React.DragEvent) => void
  className: string
  pencilClassName: string
  empty: React.ReactNode
}

function ProfileThumb({ src, editable, bannerIsDark, onPick, onDrop, onDragOver, className, pencilClassName, empty }: ThumbProps) {
  return (
    <div className={`relative shrink-0 overflow-hidden ${className}`} onDrop={onDrop} onDragOver={onDragOver}>
      {src ? (
        <img src={src} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
      ) : (
        empty
      )}
      {editable ? (
        <button
          type="button"
          aria-label={src ? "Change profile image" : "Upload profile image"}
          onClick={onPick}
          className="absolute inset-0 z-[1] flex cursor-pointer items-center justify-center bg-transparent opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100"
        >
          <PencilIcon className={`${pencilClassName} ${src && bannerIsDark ? "text-white" : "text-black"}`} />
        </button>
      ) : null}
    </div>
  )
}

function VendText({ value, primary, secondary }: { value: string; primary: string; secondary: string }) {
  const { title, year } = parseEventLine(value)
  return (
    <span className="inline-flex items-baseline gap-[5px] whitespace-nowrap">
      <span className={`font-inter text-[15px] font-normal leading-[140%] ${primary}`}>{title}</span>
      {year ? <span className={`font-inter text-[12px] italic leading-[140%] ${secondary}`}>{year}</span> : null}
    </span>
  )
}

export default function EditSharedProfile({
  publicEmailSlot,
  showLocation = true,
  showEmail = true,
  onChangeShowLocation,
  onChangeShowEmail,
  editable = true,
  mobileCollapsed = false,
  mobileExpanded = false,
  onToggleMobile,

  previousVends = EMPTY,
  previousVendsLabel = "Previous Vends",
  onChangePreviousVends,

  backHref,
  onBack,

  bannerColor = "#FFFFFF",
  backgroundColor = "#F7F7F7",
  onChangeBannerColor,
  onChangeBackgroundColor,
  bannerSwatches = EMPTY,
  backgroundSwatches = EMPTY,
  onChangeBannerSwatches,
  onChangeBackgroundSwatches,

  profileImageUrl,
  onChangeProfileImage,

  businessName = BUSINESS_PLACEHOLDER,
  onChangeBusinessName,
  displayName = NAME_PLACEHOLDER,
  onChangeDisplayName,
  locationText = LOCATION_PLACEHOLDER,
  email = EMAIL_PLACEHOLDER,
  onChangeLocationText,
  onChangeEmail,

  showAddLink = true,
  onAddLinkClick,
  linksValue,
  onChangeLinks,

  merchTags,
  onChangeMerchTags,
  onMerchClick,

  publishLabel = "Publish",
  onPublish,
  onOpenPreview,
  onSocialLinkClick,

  layout = "full",
  showToolbar = true,
  showBack = true,
  personLabel,

}: Props) {
  const panelId = useId()
  const half = layout === "half"

  /* ---------- navigation ---------- */
  const handleBack = () => {
    if (onBack) return onBack()
    const href = backHref || "/my-portfolios"
    const fn = (window as unknown as { __konfolio_attempt_exit?: (h: string) => void }).__konfolio_attempt_exit
    if (typeof fn === "function") return fn(href)
    window.location.href = href
  }

  /* ---------- mobile accordion ---------- */
  const [internalExpanded, setInternalExpanded] = useState(false)
  const isControlled = typeof onToggleMobile === "function"
  const isExpanded = !mobileCollapsed || (isControlled ? mobileExpanded : internalExpanded)
  const toggleMobile = () => (isControlled ? onToggleMobile!() : setInternalExpanded((v) => !v))

  /* ---------- previous vends ---------- */
  const [localPrevVends, setLocalPrevVends] = useState<string[]>(() => previousVends.slice(0, MAX_VENDS))
  const [newVend, setNewVend] = useState("")
  const addInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const next = previousVends.slice(0, MAX_VENDS)
    setLocalPrevVends((cur) => (cur.length === next.length && cur.every((v, i) => v === next[i]) ? cur : next))
  }, [previousVends])

  const pushPrevVends = (next: string[]) => {
    const trimmed = next.map((s) => s.trim()).filter(Boolean).slice(0, MAX_VENDS)
    setLocalPrevVends(trimmed)
    onChangePreviousVends?.(trimmed)
  }

  const addVend = (raw: string) => {
    const text = raw.trim()
    if (!text || localPrevVends.length >= MAX_VENDS) return
    pushPrevVends([...localPrevVends, text])
    setNewVend("")
    addInputRef.current?.focus()
  }

  /* ---------- text fields ---------- */
  const [localBusiness, setLocalBusiness] = useState(businessName)
  const [localName, setLocalName] = useState(displayName)
  const [localLocation, setLocalLocation] = useState(locationText)
  const [localEmail, setLocalEmail] = useState(email)

  useEffect(() => setLocalBusiness(businessName), [businessName])
  useEffect(() => setLocalName(displayName), [displayName])
  useEffect(() => setLocalLocation(locationText), [locationText])
  useEffect(() => setLocalEmail(email), [email])

  // Clears the placeholder value on focus, restores it on blur if left empty
  const field = (value: string, placeholder: string, setLocal: (v: string) => void, onChange?: (v: string) => void) => ({
    value,
    placeholder,
    readOnly: !editable,
    onFocus: () => {
      if (!editable || value.trim() !== placeholder) return
      setLocal("")
      onChange?.("")
    },
    onBlur: () => {
      if (!editable || value.trim() !== "") return
      setLocal(placeholder)
      onChange?.(placeholder)
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!editable) return
      setLocal(e.target.value)
      onChange?.(e.target.value)
    },
  })

  /* ---------- colors ---------- */
  const [localBanner, setLocalBanner] = useState(bannerColor)
  const [localBg, setLocalBg] = useState(backgroundColor)
  const [localBannerSwatches, setLocalBannerSwatches] = useState(bannerSwatches)
  const [localBgSwatches, setLocalBgSwatches] = useState(backgroundSwatches)

  useEffect(() => setLocalBanner(bannerColor), [bannerColor])
  useEffect(() => setLocalBg(backgroundColor), [backgroundColor])
  useEffect(() => setLocalBannerSwatches(bannerSwatches), [bannerSwatches])
  useEffect(() => setLocalBgSwatches(backgroundSwatches), [backgroundSwatches])

  const bannerIsDark = isDarkHexColor(localBanner)
  const tone = bannerIsDark
    ? {
        primary: "text-white",
        secondary: "text-white/40",
        placeholder: "placeholder:text-white/40",
        icon: "text-white [&_path]:stroke-white",
        hex: "#FFFFFF",
        divider: "bg-white/30",
        tag: "border-white/30 bg-white/10",
      }
    : {
        primary: "text-[#262626]",
        secondary: "text-black/40",
        placeholder: "placeholder:text-black/40",
        icon: "text-[#262626] [&_path]:stroke-[#262626]",
        hex: "#262626",
        divider: "bg-[#A5A5A5]/50",
        tag: "border-[#A5A5A5]/50 bg-transparent",
      }

  // In edit mode, untouched placeholder values render in the secondary tone
  const toneFor = (value: string, placeholder: string) =>
    editable && (!value.trim() || value.trim() === placeholder) ? tone.secondary : tone.primary

  const merchPickerClass = [
    "[&_button]:!rounded-full [&_button]:!overflow-hidden",
    bannerIsDark
      ? "[&_button]:!border-white/30 [&_button]:!bg-white/10 [&_button]:!text-white [&_span]:!text-white [&_svg]:!text-white [&_path]:!stroke-white [&_path]:!fill-white"
      : "[&_button]:!border-[#A5A5A5] [&_button]:!bg-transparent [&_button]:!text-[#262626] [&_span]:!text-[#262626] [&_svg]:!text-[#262626] [&_path]:!stroke-[#262626] [&_path]:!fill-[#262626]",
  ].join(" ")

  /* ---------- profile image ---------- */
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [localImgUrl, setLocalImgUrl] = useState(profileImageUrl || "")
  const objectUrls = useRef<string[]>([])

  useEffect(() => setLocalImgUrl(profileImageUrl || ""), [profileImageUrl])
  useEffect(() => {
    const urls = objectUrls.current
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [])

  const openFilePicker = () => editable && fileInputRef.current?.click()

  const handleFile = (file: File) => {
    if (!editable || !file.type.startsWith("image/")) return
    const url = URL.createObjectURL(file)
    objectUrls.current.push(url)
    setLocalImgUrl(url)
    onChangeProfileImage?.(file, url)
  }

  const onDrop = (e: React.DragEvent) => {
    if (!editable) return
    e.preventDefault()
    e.stopPropagation()
    const file = e.dataTransfer.files?.[0]
    if (file) handleFile(file)
  }

  const onDragOver = (e: React.DragEvent) => {
    if (!editable) return
    e.preventDefault()
    e.stopPropagation()
  }

  /* ---------- desktop location auto-width ---------- */
  const locationMeasureRef = useRef<HTMLSpanElement | null>(null)
  const [locationPxWidth, setLocationPxWidth] = useState(90)

  useLayoutEffect(() => {
    const el = locationMeasureRef.current
    if (!el) return
    setLocationPxWidth(Math.max(90, Math.ceil(el.getBoundingClientRect().width) + 2))
  }, [localLocation])

  /* ---------- derived ---------- */
  const activeLinks = useMemo(() => getActiveLinkUrls(linksValue), [linksValue])
  const safeTags = (Array.isArray(merchTags) ? merchTags : []).map(safeStr).filter(Boolean).slice(0, MAX_TAGS)
  const showLinksRow = editable || activeLinks.length > 0
  const showTags = editable || safeTags.length > 0
  const showPrevVends = editable || localPrevVends.length > 0

  const publishedLinks = (gapClass: string, boxClass: string) => (
    <div className={`flex items-center justify-center ${gapClass}`}>
      {activeLinks.map((l) => (
        <a
          key={l.key}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onSocialLinkClick?.({ key: l.key, label: l.key, url: l.url })}
          aria-label={LINK_LABELS[l.key] ?? "Link"}
          className={`flex cursor-pointer items-center justify-center ${boxClass} ${tone.icon}`}
        >
          <IconForKey k={l.key} />
        </a>
      ))}
    </div>
  )

  const publishedTags = (wrapClass: string) => (
    <div className={`flex flex-wrap gap-[7px] ${wrapClass}`}>
      {safeTags.map((t) => (
        <span
          key={t}
          className={`flex h-[24px] items-center justify-center rounded-full border px-[20px] font-inter text-[14px] font-normal leading-[140%] ${tone.tag}`}
          style={{ color: tone.hex }}
        >
          {t}
        </span>
      ))}
    </div>
  )

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) handleFile(file)
          e.target.value = ""
        }}
      />

      {/* ================= Mobile / tablet (base) ================= */}
      <section
        aria-label={personLabel}
        className={`flex w-full flex-col gap-[25px] px-5 pt-5 lg:hidden ${isExpanded ? "pb-[30px]" : "pb-5"}`}
        style={{ backgroundColor: localBanner }}
      >
        <div className="flex w-full items-center gap-[10px]">
          <div className="flex min-w-0 flex-1 items-center gap-[15px]">
            <ProfileThumb
              src={localImgUrl}
              editable={editable}
              bannerIsDark={bannerIsDark}
              onPick={openFilePicker}
              onDrop={onDrop}
              onDragOver={onDragOver}
              className="h-[45px] w-[45px] rounded-[10px] bg-[#F0F0F0]"
              pencilClassName="h-[18px] w-[18px]"
              empty={
                editable ? (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[#A5A5A5]">
                    <ImageIcon />
                  </span>
                ) : null
              }
            />

            <div className="flex min-w-0 flex-1 flex-col items-start">
              <PortfolioField label="business name" editable={editable} isDark={bannerIsDark}>
                <input
                  {...field(localBusiness, BUSINESS_PLACEHOLDER, setLocalBusiness, onChangeBusinessName)}
                  className={`w-full truncate bg-transparent font-inter text-[22px] font-normal leading-[27px] outline-none ${toneFor(localBusiness, BUSINESS_PLACEHOLDER)} ${tone.placeholder}`}
                />
              </PortfolioField>
              <PortfolioField label="your name" editable={editable} isDark={bannerIsDark}>
                <input
                  {...field(localName, NAME_PLACEHOLDER, setLocalName, onChangeDisplayName)}
                  className={`w-full truncate bg-transparent font-inter text-[15px] font-normal leading-[18px] outline-none ${tone.secondary} ${tone.placeholder}`}
                />
              </PortfolioField>
            </div>
          </div>

          {mobileCollapsed ? (
            <button
              type="button"
              aria-label={isExpanded ? "Collapse profile" : "Expand profile"}
              aria-expanded={isExpanded}
              aria-controls={panelId}
              onClick={toggleMobile}
              className={`flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center transition-transform ${tone.icon} ${isExpanded ? "rotate-180" : ""}`}
            >
              <ArrowDown className="h-6 w-6" />
            </button>
          ) : null}
        </div>

        {isExpanded ? (
          <div id={panelId} className="flex w-full flex-col gap-[25px]">
            {showLinksRow ? (
              <>
                <div className={`h-px w-full ${tone.divider}`} />
                <div className="flex w-full justify-center">
                  {editable ? (
                    <LinkPicker onAddLinkClick={onAddLinkClick} value={linksValue} onChange={onChangeLinks} bannerIsDark={bannerIsDark} />
                  ) : (
                    publishedLinks("gap-[25px]", "h-[33px] w-[33px]")
                  )}
                </div>
              </>
            ) : null}
            <div className={`h-px w-full ${tone.divider}`} />

            <div className="flex w-full flex-col items-center">
              {showTags ? (
                <div className="flex w-full justify-center">
                  {editable ? (
                    <MerchTagPicker
                      maxTags={MAX_TAGS}
                      onMerchClick={onMerchClick}
                      value={merchTags}
                      onChange={onChangeMerchTags}
                      layout="inlineLeft"
                      isDarkBanner={bannerIsDark}
                      tagClassName={PUBLISHED_TAG_SIZE}
                    />
                  ) : (
                    publishedTags("w-full justify-center")
                  )}
                </div>
              ) : null}

              {showPrevVends ? (
                <div className="mt-[20px] flex w-full flex-col items-center gap-[2px] first:mt-0">
                  <p className={`m-0 font-inter text-[14px] font-normal leading-[130%] ${tone.secondary}`}>{previousVendsLabel}</p>
                  <div
                    className={
                      localPrevVends.length >= 3
                        ? "grid grid-cols-[auto_auto] justify-center justify-items-start gap-x-[15px]"
                        : "flex flex-wrap items-center justify-center gap-x-[15px]"
                    }
                  >
                    {localPrevVends.map((value, i) =>
                      editable ? (
                        <PreviousVend
                          key={i}
                          value={value}
                          editable
                          textClassName={tone.primary}
                          onChange={(next) => pushPrevVends(localPrevVends.map((item, idx) => (idx === i ? next : item)))}
                          onDelete={() => pushPrevVends(localPrevVends.filter((_, idx) => idx !== i))}
                        />
                      ) : (
                        <VendText key={i} value={value} primary={tone.primary} secondary={tone.secondary} />
                      ),
                    )}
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
                      className={`w-full bg-transparent text-center font-inter text-[15px] leading-[140%] outline-none ${tone.secondary} ${tone.placeholder}`}
                    />
                  ) : null}
                </div>
              ) : null}

              <div className="mt-[15px] flex w-full flex-col items-center first:mt-0">
                <PortfolioField label="location" editable={editable} isDark={bannerIsDark} visible={showLocation} onVisibilityChange={onChangeShowLocation}>
                  <div className={`flex max-w-full items-center justify-center gap-[5px] ${tone.secondary}`}>
                    <LocationIcon className="h-[12px] w-[12px] shrink-0" />
                    <input
                      {...field(localLocation, LOCATION_PLACEHOLDER, setLocalLocation, onChangeLocationText)}
                      className={`min-w-0 bg-transparent text-center font-inter text-[15px] leading-[140%] outline-none ${tone.secondary} ${tone.placeholder}`}
                    />
                  </div>
                </PortfolioField>
                <PortfolioField label="email" editable={editable} isDark={bannerIsDark} visible={showEmail} onVisibilityChange={onChangeShowEmail}>
                  {!editable && publicEmailSlot !== undefined ? (
                    <div className={tone.secondary}>{publicEmailSlot}</div>
                  ) : (
                    <input
                      {...field(localEmail, EMAIL_PLACEHOLDER, setLocalEmail, onChangeEmail)}
                      className={`w-full bg-transparent text-center font-inter text-[15px] leading-[140%] outline-none ${tone.secondary} ${tone.placeholder}`}
                    />
                  )}
                </PortfolioField>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* ================= Laptop+ ================= */}
      <header
        aria-label={personLabel}
        className={
          half
            ? "relative hidden w-full lg:flex"
            : "relative hidden w-full justify-center px-6 py-5 lg:flex min-[1190px]:px-0"
        }
        style={half ? undefined : { backgroundColor: localBanner }}
      >
        {editable && showBack && !half ? (
          <button
            type="button"
            aria-label="Back"
            onClick={(e) => {
              e.preventDefault()
              handleBack()
            }}
            className={`absolute left-[28px] top-1/2 z-[20] hidden h-[30px] w-[30px] -translate-y-1/2 cursor-pointer items-center justify-center min-[1300px]:flex min-[1440px]:left-[100px] ${tone.icon}`}
          >
            <ArrowLeft className="h-[30px] w-[30px]" />
          </button>
        ) : null}

        <div className={`flex w-full items-start gap-5 ${half ? "" : "max-w-[1141px]"}`}>
          <ProfileThumb
            src={localImgUrl}
            editable={editable}
            bannerIsDark={bannerIsDark}
            onPick={openFilePicker}
            onDrop={onDrop}
            onDragOver={onDragOver}
            className="h-[100px] w-[100px] rounded-[12px] bg-white"
            pencilClassName="h-[24px] w-[24px]"
            empty={
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-[40px] w-[40px] text-[#A5A5A5] [&_path]:fill-[#A5A5A5] [&_path]:stroke-[#A5A5A5]">
                  <ImageIcon />
                </div>
              </div>
            }
          />

          {/* Left: business name / links / merch */}
          <div className="flex min-h-[100px] min-w-0 flex-1 flex-col items-start justify-between gap-[10px]">
            {/* Half layout: leave room for the name/location/email corner */}
            <div className={`w-full ${half ? "pr-[210px]" : ""}`}>
              <PortfolioField label="business name" editable={editable} isDark={bannerIsDark} indicatorPlacement="inline">
                <input
                  {...field(localBusiness, BUSINESS_PLACEHOLDER, setLocalBusiness, onChangeBusinessName)}
                  className={`w-full bg-transparent font-inter text-[22px] font-normal leading-[27px] outline-none ${toneFor(localBusiness, BUSINESS_PLACEHOLDER)} ${tone.placeholder}`}
                />
              </PortfolioField>
            </div>

            {showLinksRow ? (
              editable ? (
                <div className="flex items-center">
                  <LinkPicker onAddLinkClick={onAddLinkClick} value={linksValue} onChange={onChangeLinks} bannerIsDark={bannerIsDark} />
                </div>
              ) : (
                publishedLinks("gap-[10px]", "h-[22px] w-[22px] [&_svg]:!h-[22px] [&_svg]:!w-[22px]")
              )
            ) : null}

            {showTags ? (
              editable ? (
                <div className={`w-full ${merchPickerClass}`}>
                  <MerchTagPicker
                    singleLine
                    maxTags={MAX_TAGS}
                    onMerchClick={onMerchClick}
                    layout="inlineLeft"
                    value={merchTags}
                    onChange={onChangeMerchTags}
                    isDarkBanner={bannerIsDark}
                    tagClassName={PUBLISHED_TAG_SIZE}
                  />
                </div>
              ) : (
                publishedTags("gap-[10px]")
              )
            ) : null}
          </div>

          {/* Right: name / location / email */}
          <div
            className={
              half
                ? "absolute right-0 top-0 flex flex-col items-end gap-[4px]"
                : "flex shrink-0 flex-col items-end"
            }
          >
            <PortfolioField label="your name" editable={editable} isDark={bannerIsDark} indicatorPlacement="trailing">
              <input
                {...field(localName, NAME_PLACEHOLDER, setLocalName, onChangeDisplayName)}
                className={`block h-[18px] w-full p-0 bg-transparent text-right font-inter text-[15px] font-normal leading-[18px] outline-none ${tone.primary} ${tone.placeholder}`}
              />
            </PortfolioField>

            <div className="relative flex h-[18px] w-full items-center justify-end">
              <span
                ref={locationMeasureRef}
                aria-hidden="true"
                className="absolute -left-[9999px] top-0 whitespace-pre font-inter text-[15px] font-normal leading-[18px]"
              >
                {localLocation}
              </span>
              <PortfolioField label="location" editable={editable} isDark={bannerIsDark} visible={showLocation} onVisibilityChange={onChangeShowLocation} indicatorPlacement="trailing">
                <div className="flex h-[18px] w-full items-center justify-end">
                  <span className={`mr-[5px] inline-flex shrink-0 items-center ${tone.secondary} [&_path]:fill-current`}>
                    <LocationIcon className="h-[12px] w-[12px]" />
                  </span>
                  <input
                    {...field(localLocation, LOCATION_PLACEHOLDER, setLocalLocation, onChangeLocationText)}
                    style={{ width: `${locationPxWidth}px` }}
                    className={`${half ? "max-w-[180px]" : "max-w-[238px]"} block h-[18px] p-0 bg-transparent text-right font-inter text-[15px] font-normal leading-[18px] outline-none ${tone.secondary} ${tone.placeholder}`}
                  />
                </div>
              </PortfolioField>
            </div>

            <PortfolioField label="email" editable={editable} isDark={bannerIsDark} visible={showEmail} onVisibilityChange={onChangeShowEmail} indicatorPlacement="trailing">
              {!editable && publicEmailSlot !== undefined ? (
                <div className={`font-inter text-[15px] leading-[18px] ${tone.secondary}`}>{publicEmailSlot}</div>
              ) : (
                <input
                  {...field(localEmail, EMAIL_PLACEHOLDER, setLocalEmail, onChangeEmail)}
                  className={`block h-[18px] w-full p-0 bg-transparent text-right font-inter text-[15px] font-normal leading-[18px] outline-none ${tone.secondary} ${tone.placeholder}`}
                />
              )}
            </PortfolioField>
          </div>
        </div>
      </header>

      {/* ================= Edit toolbar (all sizes) ================= */}
      {editable && showToolbar ? (
        <SharedEditToolbar
          publishLabel={publishLabel}
          onPublish={onPublish}
          onOpenPreview={onOpenPreview}
          bannerColor={localBanner}
          backgroundColor={localBg}
          onChangeBannerColor={(hex) => {
            setLocalBanner(hex)
            onChangeBannerColor?.(hex)
          }}
          onChangeBackgroundColor={(hex) => {
            setLocalBg(hex)
            onChangeBackgroundColor?.(hex)
          }}
          bannerSwatches={localBannerSwatches}
          backgroundSwatches={localBgSwatches}
          onChangeBannerSwatches={(next) => {
            setLocalBannerSwatches(next)
            onChangeBannerSwatches?.(next)
          }}
          onChangeBackgroundSwatches={(next) => {
            setLocalBgSwatches(next)
            onChangeBackgroundSwatches?.(next)
          }}
        />
      ) : null}
    </>
  )
}