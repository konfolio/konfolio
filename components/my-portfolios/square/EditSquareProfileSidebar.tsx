// components/my-portfolios/square/EditSquareProfileSidebar.tsx
"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import ArrowLeft from "@/components/icons/ArrowLeft"
import ArrowDown from "@/components/icons/ArrowDown"
import { PortfolioField, PreviousVend } from "@/components/my-portfolios/PortfolioEditingIndicators"
import ImageIcon from "@/components/icons/ImageIcon"
import PencilIcon from "@/components/icons/PencilIcon"
import SecondaryButton from "@/components/buttons/SecondaryButton"
import Link from "next/link"

import BrushIcon from "@/components/icons/BrushIcon"
import LocationIcon from "@/components/icons/LocationIcon"
import OpenTabIcon from "@/components/icons/OpenTabIcon"

import HomeIcon from "@/components/icons/HomeIcon"
import ShopIcon from "@/components/icons/ShopIcon"
import InstagramIcon from "@/components/icons/InstagramIcon"
import XIcon from "@/components/icons/XIcon"
import FacebookIcon from "@/components/icons/FacebookIcon"
import TumblrIcon from "@/components/icons/TumblrIcon"
import PixivIcon from "@/components/icons/PixivIcon"
import BlueskyIcon from "@/components/icons/BlueskyIcon"

import MerchTagPicker from "@/components/my-portfolios/MerchTagPicker"
import LinkPicker, { type LinkPickerValue } from "@/components/my-portfolios/LinkPicker"
import ColorPicker from "@/components/my-portfolios/ColorPicker"

type Props = {
  publicEmailSlot?: import("react").ReactNode
  showLocation?: boolean
  showEmail?: boolean
  onChangeShowLocation?: (visible: boolean) => void
  onChangeShowEmail?: (visible: boolean) => void
  editable?: boolean
  mobileCollapsed?: boolean
  mobileExpanded?: boolean
  onToggleMobile?: () => void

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
  displayName?: string
  onChangeBusinessName?: (val: string) => void
  onChangeDisplayName?: (val: string) => void

  showAddLink?: boolean
  onAddLinkClick?: () => void

  linksValue?: LinkPickerValue
  onChangeLinks?: (next: LinkPickerValue) => void

  showMerchTag?: boolean
  onMerchClick?: () => void

  merchTags?: string[]
  onChangeMerchTags?: (next: string[]) => void

  previousVends?: string[]
  onChangePreviousVends?: (vals: string[]) => void

  locationText?: string
  email?: string
  onChangeLocationText?: (val: string) => void
  onChangeEmail?: (val: string) => void

  publishLabel?: string
  onPublish?: () => void
  onOpenPreview?: () => void

  onSocialLinkClick?: (link: {
    key?: string
    label?: string
    url?: string
  }) => void
}

// Makes the editor's MerchTagPicker tags match the published tags
const merchTagSizeClass = [
  "[&>div]:!gap-[10px]",
  "[&_.group]:!h-[24px]",
  "[&_.group>div]:!flex",
  "[&_.group>div]:!px-[20px]",
  "[&_.group>div]:!border-[0.5px]",
  "[&_span]:!text-[14px]",
  "[&_span]:!leading-[150%]",
].join(" ")

type OpenPicker = "banner" | "background" | null

function safeStr(x: any) {
  return String(x ?? "").trim()
}

function isDarkHexColor(hex: string) {
  const clean = String(hex || "").replace("#", "").trim()

  const full =
    clean.length === 3
      ? clean
        .split("")
        .map((c) => c + c)
        .join("")
      : clean

  if (full.length !== 6) return false

  const r = parseInt(full.slice(0, 2), 16)
  const g = parseInt(full.slice(2, 4), 16)
  const b = parseInt(full.slice(4, 6), 16)

  if ([r, g, b].some((n) => Number.isNaN(n))) return false

  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance < 0.5
}

function normalizeUrl(raw: string): string {
  const v = safeStr(raw)
  if (!v) return ""
  const lower = v.toLowerCase()
  if (lower.startsWith("http://") || lower.startsWith("https://")) return v
  return `https://${v}`
}

function getActiveLinkUrls(value: LinkPickerValue | undefined): Array<{ key: string; url: string }> {
  const v: any = value as any
  if (!v) return []

  const activeKeys: string[] = Array.isArray(v.activeKeys) ? v.activeKeys : []
  const linksByKey: Record<string, string> =
    v.linksByKey && typeof v.linksByKey === "object" ? (v.linksByKey as Record<string, string>) : {}

  return activeKeys
    .map((k) => ({ key: k, url: normalizeUrl(linksByKey[k] ?? "") }))
    .filter((x) => Boolean(x.url))
}

function iconLabelForKey(key: string) {
  if (key === "website") return "Website"
  if (key === "shop") return "Shop"
  if (key === "instagram") return "Instagram"
  if (key === "x") return "X"
  if (key === "facebook") return "Facebook"
  if (key === "tumblr") return "Tumblr"
  if (key === "pixiv") return "Pixiv"
  if (key === "bluesky") return "Bluesky"
  return "Link"
}

function IconForKey({ k, className = "w-[24px] h-[24px]" }: { k: string; className?: string }) {
  if (k === "website") return <HomeIcon className={className} />
  if (k === "shop") return <ShopIcon className={className} />
  if (k === "instagram") return <InstagramIcon className={className} />
  if (k === "x") return <XIcon className={className} />
  if (k === "facebook") return <FacebookIcon className={className} />
  if (k === "tumblr") return <TumblrIcon className={className} />
  if (k === "pixiv") return <PixivIcon className={className} />
  if (k === "bluesky") return <BlueskyIcon className={className} />
  return <HomeIcon className={className} />
}

function KonfolioLogo({ primaryTextColor }: { primaryTextColor: string }) {
  return (
    <Link
      href="/explore"
      aria-label="Go to Explore"
      className="block h-[18.67px] w-[84px] select-none opacity-50 cursor-pointer"
    >
      <div
        style={{
          fontFamily: "Inknut Antiqua",
          fontStyle: "normal",
          fontWeight: 600,
          fontSize: "18.1193px",
          letterSpacing: "-0.02em",
          lineHeight: "18.67px",
          color: primaryTextColor,
          whiteSpace: "nowrap",
        }}
      >
        konfolio
      </div>
    </Link>
  )
}

export default function EditSquareProfileSidebar({
  showLocation = true,
  publicEmailSlot,
  showEmail = true,
  onChangeShowLocation,
  onChangeShowEmail,
  editable = true,
  mobileCollapsed = false,
  mobileExpanded = false,
  onToggleMobile,

  backHref,
  onBack,

  bannerColor = "#FFFFFF",
  backgroundColor = "#F7F7F7",
  onChangeBannerColor,
  onChangeBackgroundColor,

  bannerSwatches = [],
  backgroundSwatches = [],
  onChangeBannerSwatches,
  onChangeBackgroundSwatches,

  profileImageUrl,
  onChangeProfileImage,

  businessName = "Business Name",
  displayName = "Your Name",
  onChangeBusinessName,
  onChangeDisplayName,

  showAddLink = true,
  onAddLinkClick,
  linksValue,
  onChangeLinks,

  showMerchTag = true,
  onMerchClick,
  merchTags,
  onChangeMerchTags,

  previousVends,
  onChangePreviousVends,

  locationText = "City, State",
  email = "myemailaddress@konfolio.com",
  onChangeLocationText,
  onChangeEmail,

  publishLabel = "Publish",
  onPublish,
  onOpenPreview,

  onSocialLinkClick,
}: Props) {
  const [localBusiness, setLocalBusiness] = useState(businessName)
  const [localDisplay, setLocalDisplay] = useState(displayName)
  const [localLocation, setLocalLocation] = useState(locationText)
  const [localEmail, setLocalEmail] = useState(email)

  useEffect(() => setLocalBusiness(businessName), [businessName])
  useEffect(() => setLocalDisplay(displayName), [displayName])
  useEffect(() => setLocalLocation(locationText), [locationText])
  useEffect(() => setLocalEmail(email), [email])

  const [localPrevVends, setLocalPrevVends] = useState<string[]>([])
  const [newVend, setNewVend] = useState("")
  const addInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (previousVends === undefined) return
    setLocalPrevVends(previousVends.slice(0, 4))
  }, [previousVends])

  const pushPrevVends = (next: string[]) => {
    const trimmed = next.map((s) => s.trim()).filter(Boolean).slice(0, 4)
    setLocalPrevVends(trimmed)
    onChangePreviousVends?.(trimmed)
  }

  const addVend = (raw: string) => {
    const text = (raw || "").trim()
    if (!text) return
    if (localPrevVends.length >= 4) return
    pushPrevVends([...localPrevVends, text])
    setNewVend("")
    addInputRef.current?.focus()
  }

  const deleteVendAt = (idx: number) => {
    const next = localPrevVends.filter((_, i) => i !== idx)
    pushPrevVends(next)
  }

  const showPrevVendsSection = editable || localPrevVends.length > 0

  const [localBanner, setLocalBanner] = useState(bannerColor)
  const [localBg, setLocalBg] = useState(backgroundColor)
  useEffect(() => setLocalBanner(bannerColor), [bannerColor])
  useEffect(() => setLocalBg(backgroundColor), [backgroundColor])

  const [localBannerSwatches, setLocalBannerSwatches] = useState<string[]>(bannerSwatches)
  const [localBgSwatches, setLocalBgSwatches] = useState<string[]>(backgroundSwatches)
  useEffect(() => setLocalBannerSwatches(bannerSwatches), [bannerSwatches])
  useEffect(() => setLocalBgSwatches(backgroundSwatches), [backgroundSwatches])

  const [openPicker, setOpenPicker] = useState<OpenPicker>(null)

  const colorPopoverRef = useRef<HTMLDivElement | null>(null)
  const colorButtonsWrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!openPicker) return

    const onDown = (e: MouseEvent | PointerEvent) => {
      const pop = colorPopoverRef.current
      const btnWrap = colorButtonsWrapRef.current
      const target = e.target as Node | null

      if (!target) return
      if (pop?.contains(target)) return
      if (btnWrap?.contains(target)) return

      setOpenPicker(null)
    }

    window.addEventListener("pointerdown", onDown)
    return () => window.removeEventListener("pointerdown", onDown)
  }, [openPicker])

  const togglePicker = (which: Exclude<OpenPicker, null>) => {
    setOpenPicker((prev) => (prev === which ? null : which))
  }

  const pickerLabel = openPicker === "banner" ? "Banner Color" : "Background Color"
  const pickerHex = openPicker === "banner" ? localBanner : localBg
  const pickerSwatches = openPicker === "banner" ? localBannerSwatches : localBgSwatches

  const setPickerHex = (hex: string) => {
    if (!editable) return

    if (openPicker === "banner") {
      setLocalBanner(hex)
      onChangeBannerColor?.(hex)
    } else if (openPicker === "background") {
      setLocalBg(hex)
      onChangeBackgroundColor?.(hex)
    }
  }

  const setPickerSwatches = (next: string[]) => {
    if (!editable) return

    if (openPicker === "banner") {
      setLocalBannerSwatches(next)
      onChangeBannerSwatches?.(next)
    } else if (openPicker === "background") {
      setLocalBgSwatches(next)
      onChangeBackgroundSwatches?.(next)
    }
  }

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [localImgUrl, setLocalImgUrl] = useState(profileImageUrl || "")
  const objectUrls = useRef<string[]>([])

  useEffect(() => setLocalImgUrl(profileImageUrl || ""), [profileImageUrl])

  useEffect(() => {
    return () => {
      objectUrls.current.forEach((u) => URL.revokeObjectURL(u))
      objectUrls.current = []
    }
  }, [])

  const openFilePicker = () => {
    if (!editable) return
    fileInputRef.current?.click()
  }

  const handleFile = (file: File) => {
    if (!editable) return
    if (!file.type.startsWith("image/")) return
    const url = URL.createObjectURL(file)
    objectUrls.current.push(url)
    setLocalImgUrl(url)
    onChangeProfileImage?.(file, url)
  }

  const onFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!editable) return
    const file = e.target.files?.[0]
    if (!file) return
    handleFile(file)
    e.target.value = ""
  }

  const onDrop = (e: React.DragEvent) => {
    if (!editable) return
    e.preventDefault()
    e.stopPropagation()
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    handleFile(file)
  }

  const onDragOver = (e: React.DragEvent) => {
    if (!editable) return
    e.preventDefault()
    e.stopPropagation()
  }

  const activeLinks = useMemo(() => getActiveLinkUrls(linksValue), [linksValue])

  const bannerIsDark = useMemo(() => isDarkHexColor(localBanner), [localBanner])

  const secondaryTextClass = bannerIsDark ? "text-white/40" : "text-black/40"
  const secondaryPlaceholderClass = bannerIsDark ? "placeholder:text-white/40" : "placeholder:text-black/40"

  const primaryTextClass = bannerIsDark ? "text-white" : "text-[#262626]"
  const primaryStrokeClass = bannerIsDark
    ? "[&_path]:stroke-white"
    : "[&_path]:stroke-[#262626]"
  const primaryTextColor = bannerIsDark ? "#FFFFFF" : "#262626"
  const primarySocialIconClass = bannerIsDark
    ? "[&_svg]:text-white [&_path]:!fill-white [&_path]:!stroke-none [&_circle]:!fill-white"
    : "[&_svg]:text-[#262626] [&_path]:!fill-[#262626] [&_path]:!stroke-none [&_circle]:!fill-[#262626]"

  /* ============================== MOBILE ============================== */
  if (mobileCollapsed) {
    return (
      <section
        className="flex w-full flex-col items-center gap-[25px] px-[20px] pb-[30px] pt-[20px] text-left lg:hidden"
        style={{ backgroundColor: localBanner }}
        aria-expanded={mobileExpanded}
      >
        <div className="flex w-full items-center gap-[10px]">
          <div className="flex min-w-0 flex-1 items-center gap-[15px]">
            <button
              type="button"
              aria-label="Profile image"
              onClick={editable ? openFilePicker : undefined}
              onDrop={onDrop}
              onDragOver={onDragOver}
              className={[
                "group/photo relative h-[45px] w-[45px] shrink-0 overflow-hidden rounded-[10px] bg-white/10",
                editable ? "cursor-pointer" : "cursor-default",
              ].join(" ")}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={onFileInputChange}
              />

              {editable && (
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center opacity-0 transition-opacity group-hover/photo:opacity-100 group-focus-visible/photo:opacity-100">
                  <PencilIcon className={`h-[18px] w-[18px] ${localImgUrl && bannerIsDark ? "text-white" : "text-black"}`} />
                </span>
              )}
              {localImgUrl ? (
                <img
                  src={localImgUrl}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                  draggable={false}
                />
              ) : (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[#A5A5A5]">
                  <ImageIcon />
                </div>
              )}
            </button>

            <div className="flex min-w-0 flex-1 flex-col items-start gap-[6px] py-[2px]">
              {editable ? (
                <PortfolioField label="business name" editable={editable} isDark={bannerIsDark}><input
                  value={localBusiness}
                  onChange={(e) => {
                    setLocalBusiness(e.target.value)
                    onChangeBusinessName?.(e.target.value)
                  }}
                  placeholder="Business Name"
                  className={[
                    `min-h-[24px] w-full bg-transparent text-left font-inter text-[22px] font-normal leading-[140%] ${secondaryPlaceholderClass} outline-none`,
                    primaryTextClass,
                  ].join(" ")}
                /></PortfolioField>
              ) : (
                <p
                  className={[
                    "m-0 min-h-[24px] w-full truncate text-left font-inter text-[22px] font-normal leading-[140%]",
                    primaryTextClass,
                  ].join(" ")}
                >
                  {safeStr(localBusiness) || "Business Name"}
                </p>
              )}

              {editable ? (
                <PortfolioField label="your name" editable={editable} isDark={bannerIsDark}><input
                  value={localDisplay}
                  onChange={(e) => {
                    setLocalDisplay(e.target.value)
                    onChangeDisplayName?.(e.target.value)
                  }}
                  placeholder="Your Name"
                  className={`-mt-[4px] min-h-[24px] w-full bg-transparent text-left font-inter text-[15px] font-normal leading-[140%] ${secondaryTextClass} ${secondaryPlaceholderClass} outline-none`}
                /></PortfolioField>
              ) : (
                <p className={`-mt-[4px] m-0 min-h-[24px] w-full truncate text-left font-inter text-[15px] font-normal leading-[140%] ${secondaryTextClass}`}>
                  {safeStr(localDisplay) || "Your Name"}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            aria-label="Open full profile"
            onClick={onToggleMobile}
            className={[
              "flex h-[32px] w-[32px] shrink-0 items-center justify-center transition-transform cursor-pointer",
              primaryStrokeClass,
              mobileExpanded ? "rotate-180" : "",
            ].join(" ")}
          >
            <ArrowDown className="h-[20px] w-[20px]" />
          </button>
        </div>

        {mobileExpanded ? (
          <>
            <div className="h-px w-full bg-[#A5A5A5]/50" />

            <div className="flex w-full justify-center">
              {editable ? (
                <LinkPicker
                  onAddLinkClick={onAddLinkClick}
                  value={linksValue}
                  onChange={onChangeLinks}
                  bannerIsDark={bannerIsDark}
                />
              ) : (
                <div className="flex items-center justify-center gap-[25px]">
                  {activeLinks.map((l) => (
                    <a
                      key={l.key}
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        onSocialLinkClick?.({
                          key: l.key,
                          label: l.key,
                          url: l.url,
                        })
                      }
                      aria-label={iconLabelForKey(l.key)}
                      className={[
                        "flex h-[22px] w-[22px] shrink-0 items-center justify-center cursor-pointer [&_svg]:!h-[22px] [&_svg]:!w-[22px]",
                        primarySocialIconClass,
                      ].join(" ")}
                    >
                      <IconForKey k={l.key} className="h-[22px] w-[22px]" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="h-px w-full bg-[#A5A5A5]/50" />

            <div className="flex w-full justify-center">
              {editable ? (
                <MerchTagPicker
                  maxTags={8}
                  maxRows={4}
                  onMerchClick={onMerchClick}
                  value={merchTags}
                  onChange={onChangeMerchTags}
                  layout="inlineLeft"
                  isDarkBanner={bannerIsDark}
                />
              ) : (
                <div className="flex w-full flex-wrap justify-center gap-[7px]">
                  {(Array.isArray(merchTags) ? merchTags : []).slice(0, 8).map((t) => (
                    <div
                      key={t}
                      className={[
                        "flex h-[24px] items-center justify-center rounded-full border border-[0.5px] px-[20px] py-[7px]",
                        bannerIsDark ? "border-white/30" : "border-[#A5A5A5]/50",
                      ].join(" ")}
                      style={{
                        backgroundColor: bannerIsDark
                          ? "rgba(255, 255, 255, 0.1)"
                          : "transparent",
                      }}
                    >
                      <span
                        className={[
                          "font-inter text-[14px] font-normal leading-[140%]",
                          primaryTextClass,
                        ].join(" ")}
                      >
                        {safeStr(t)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {showPrevVendsSection ? (
              <div className="flex w-full flex-col items-center gap-[10px]">
                <p className={`m-0 w-full text-center font-inter text-[14px] font-normal leading-[130%] ${secondaryTextClass}`}>
                  Previous Vends
                </p>

                <div
                  className={[
                    "w-full justify-center gap-x-[18px] gap-y-[10px]",
                    localPrevVends.length === 4
                      ? "grid grid-cols-2 justify-items-center"
                      : "flex flex-wrap items-center",
                  ].join(" ")}
                >
                  {localPrevVends.map((value, i) => (
                    <PreviousVend key={i} value={value} editable={editable} textClassName={primaryTextClass}
                      onChange={(next) => pushPrevVends(localPrevVends.map((item, index) => index === i ? next : item))}
                      onDelete={() => deleteVendAt(i)} />
                  ))}

                  {editable && localPrevVends.length < 4 ? (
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
                      placeholder={localPrevVends.length > 0 ? "Type an event..." : "Vended Event 2026"}
                      className={`w-full bg-transparent text-center font-inter text-[15px] leading-[140%] ${secondaryTextClass} ${secondaryPlaceholderClass} outline-none`}
                    />
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="flex w-full flex-col items-center gap-[10px]">
              <PortfolioField label="location" editable={editable} isDark={bannerIsDark} visible={showLocation} onVisibilityChange={onChangeShowLocation}><div className={`flex max-w-full items-center justify-center gap-[5px] ${secondaryTextClass}`}>
                <LocationIcon className="h-[12px] w-[12px] shrink-0" />

                {editable ? (
                  <input
                    value={localLocation}
                    onChange={(e) => {
                      setLocalLocation(e.target.value)
                      onChangeLocationText?.(e.target.value)
                    }}
                    placeholder="City, State"
                    className={`min-w-0 bg-transparent text-center font-inter text-[15px] leading-[140%] ${secondaryTextClass} ${secondaryPlaceholderClass} outline-none`}
                  />
                ) : (
                  <span className={`min-w-0 truncate text-center font-inter text-[15px] leading-[140%] ${secondaryTextClass}`}>
                    {safeStr(localLocation) || "City, State"}
                  </span>
                )}
              </div></PortfolioField>

              <PortfolioField label="email" editable={editable} isDark={bannerIsDark} visible={showEmail} onVisibilityChange={onChangeShowEmail}>
                {!editable && publicEmailSlot !== undefined ? (
                  <div className={`font-inter text-[15px] leading-[21px] ${secondaryTextClass}`}>{publicEmailSlot}</div>
                ) : editable ? (
                  <input
                    value={localEmail}
                    onChange={(e) => {
                      setLocalEmail(e.target.value)
                      onChangeEmail?.(e.target.value)
                    }}
                    placeholder="myemailaddress@konfolio.com"
                    className={`block h-[21px] w-full p-0 text-center font-inter font-normal text-[15px] leading-[21px] ${secondaryTextClass} ${secondaryPlaceholderClass} bg-transparent outline-none`}
                  />
                ) : (
                  <p className={`m-0 w-full text-center font-inter font-normal text-[15px] leading-[21px] ${secondaryTextClass}`}>
                    {safeStr(localEmail)}
                  </p>
                )}
              </PortfolioField>
            </div>

            {editable ? (
              <>
                <div ref={colorButtonsWrapRef} className="relative flex w-full items-center justify-center -ml-[30px] gap-[8px]">
                  <BrushIcon
                    className={[
                      "h-[16px] w-[16px]",
                      bannerIsDark ? "text-white" : "text-[#262626]",
                    ].join(" ")}
                  />

                  <button
                    type="button"
                    onClick={() => togglePicker("banner")}
                    aria-label="Pick banner color"
                    className="relative h-[36px] w-[36px] overflow-hidden rounded-full border border-[rgba(165,165,165,0.5)] bg-white cursor-pointer"
                  >
                    <span className="absolute inset-0" style={{ backgroundColor: localBanner }} />
                  </button>

                  <button
                    type="button"
                    onClick={() => togglePicker("background")}
                    aria-label="Pick background color"
                    className="relative h-[36px] w-[36px] overflow-hidden rounded-full border border-[rgba(165,165,165,0.5)] bg-white cursor-pointer"
                  >
                    <span className="absolute inset-0" style={{ backgroundColor: localBg }} />
                  </button>

                  {openPicker ? (
                    <div ref={colorPopoverRef} className="absolute left-1/2 top-[48px] z-[120] w-[276px] -translate-x-1/2">
                      <ColorPicker
                        label={pickerLabel}
                        valueHex={pickerHex}
                        onChangeHex={setPickerHex}
                        swatches={pickerSwatches}
                        onChangeSwatches={setPickerSwatches}
                        onRequestClose={() => setOpenPicker(null)}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="flex w-full items-center justify-center gap-[10px] pt-[4px]">
                  <SecondaryButton
                    onClick={onPublish}
                    className={
                      bannerIsDark
                        ? "border-white text-white"
                        : "border-[#262626] text-[#262626]"
                    }
                  >
                    {publishLabel}
                  </SecondaryButton>

                  <button
                    type="button"
                    aria-label="Open preview"
                    onClick={onOpenPreview}
                    className={[
                      "flex h-[30px] w-[30px] items-center justify-center rounded-full border cursor-pointer",
                      bannerIsDark ? "border-white" : "border-[#262626]",
                    ].join(" ")}
                  >
                    <OpenTabIcon
                      className={[
                        "h-[16px] w-[16px]",
                        bannerIsDark ? "[&_path]:stroke-white" : "[&_path]:stroke-[#262626]",
                      ].join(" ")}
                    />
                  </button>
                </div>
              </>
            ) : null}
          </>
        ) : null}
      </section>
    )
  }

  /* ============================== DESKTOP ============================== */
  return (
    <aside
      className={[
        "relative flex shrink-0 self-stretch flex-col items-center gap-[10px] lg:min-h-screen",
        editable ? "w-full max-w-[316px] px-[20px]" : "w-[clamp(240px,25vw,316px)] px-[16px] py-[30px] lg:py-[40px]",
      ].join(" ")}
      style={{ backgroundColor: localBanner }}
    >
      {editable ? (
        <div
          className="sticky top-0 z-[30] flex w-full max-w-[276px] items-center justify-center pt-[30px] pb-[10px] lg:pt-[40px]"
          style={{ backgroundColor: localBanner }}
        >
          <div className="relative flex h-[36px] w-full items-center justify-center">
            <div className="absolute left-0 top-1/2 -translate-y-1/2">
              <button
                type="button"
                aria-label="Back"
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  if (onBack) onBack()
                  else window.location.href = backHref
                }}
                className={[
                  "w-[30px] h-[30px] flex items-center justify-center cursor-pointer",
                  primaryStrokeClass,
                ].join(" ")}
              >
                <ArrowLeft className="w-[30px] h-[30px]" />
              </button>
            </div>

            <div
              ref={colorButtonsWrapRef}
              className="relative flex items-center justify-end gap-[5px] w-[98px] h-[36px]"
            >
              <div
                className={[
                  "w-[16px] h-[16px] flex items-center justify-center",
                  bannerIsDark ? "text-white" : "text-[#262626]",
                ].join(" ")}
              >
                <BrushIcon className="w-[16px] h-[16px]" />
              </div>

              <button
                type="button"
                onClick={() => togglePicker("banner")}
                aria-label="Pick banner color"
                className="w-[36px] h-[36px] rounded-full border border-[rgba(165,165,165,0.5)] bg-white cursor-pointer relative overflow-hidden"
              >
                <span className="absolute inset-0" style={{ backgroundColor: localBanner }} />
              </button>

              <button
                type="button"
                onClick={() => togglePicker("background")}
                aria-label="Pick background color"
                className="w-[36px] h-[36px] rounded-full border border-[rgba(165,165,165,0.5)] bg-white cursor-pointer relative overflow-hidden"
              >
                <span className="absolute inset-0" style={{ backgroundColor: localBg }} />
              </button>

              {openPicker ? (
                <div
                  ref={colorPopoverRef}
                  className="absolute z-[200] top-[52px] left-1/2 -translate-x-1/2 w-[276px]"
                >
                  <ColorPicker
                    label={pickerLabel}
                    valueHex={pickerHex}
                    onChangeHex={setPickerHex}
                    swatches={pickerSwatches}
                    onChangeSwatches={setPickerSwatches}
                    onRequestClose={() => setOpenPicker(null)}
                  />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div className="sticky top-[30px] z-[30] -mb-[10px] flex h-0 w-full justify-center lg:top-[40px]">
          <div className="absolute top-0">
            <KonfolioLogo primaryTextColor={primaryTextColor} />
          </div>
        </div>
      )}

      <div
        className={[
          "w-full max-w-[276px] flex-1 flex flex-col items-center justify-center",
          editable ? "gap-[30px]" : "mt-[28px] gap-[20px]",
        ].join(" ")}
      >
        <div className="w-full max-w-[276px] flex flex-col items-center gap-[10px]">
          <div
            className={[
              "relative aspect-square w-[clamp(120px,min(14vw,24vh),189px)] shrink-0 overflow-hidden rounded-[8%] bg-white",
              editable ? "cursor-pointer" : "cursor-default",
            ].join(" ")}
            onDrop={onDrop}
            onDragOver={onDragOver}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={onFileInputChange}
            />

            {editable ? (
              <button
                type="button"
                className="group/photo absolute inset-0 z-[1] cursor-pointer"
                aria-label="Upload profile image"
                onClick={openFilePicker}
              >
                <span className="sr-only">Upload</span>
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover/photo:opacity-100 group-focus-visible/photo:opacity-100">
                  <PencilIcon className={`h-[24px] w-[24px] ${localImgUrl && bannerIsDark ? "text-white" : "text-black"}`} />
                </span>
              </button>
            ) : null}

            {localImgUrl ? (
              <img
                src={localImgUrl}
                alt=""
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                draggable={false}
              />
            ) : null}

            {!localImgUrl && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-[5px]">
                <div className="w-[52px] h-[52px] flex items-center justify-center text-[#A5A5A5] [&_path]:stroke-[#A5A5A5] [&_path]:fill-[#A5A5A5]">
                  <ImageIcon />
                </div>
                <p className="m-0 w-[74%] font-inter font-normal text-[11px] leading-[13px] text-center text-black/40">
                  {editable ? "Drop image here or click to open files" : ""}
                </p>
              </div>
            )}
          </div>

          <div className="w-full flex flex-col items-center">
            {editable ? (
              <PortfolioField label="business name" editable={editable} isDark={bannerIsDark}><input
                value={localBusiness}
                onChange={(e) => {
                  setLocalBusiness(e.target.value)
                  onChangeBusinessName?.(e.target.value)
                }}
                placeholder="Business Name"
                className={[
                  `w-full text-center font-inter font-normal text-[22px] leading-[140%] ${secondaryPlaceholderClass} bg-transparent outline-none`,
                  primaryTextClass,
                ].join(" ")}
              /></PortfolioField>
            ) : (
              <p
                className={[
                  "m-0 w-full text-center font-inter font-normal text-[22px] leading-[140%]",
                  primaryTextClass,
                ].join(" ")}
              >
                {safeStr(localBusiness) || "Business Name"}
              </p>
            )}

            {editable ? (
              <PortfolioField label="your name" editable={editable} isDark={bannerIsDark}><input
                value={localDisplay}
                onChange={(e) => {
                  setLocalDisplay(e.target.value)
                  onChangeDisplayName?.(e.target.value)
                }}
                placeholder="Your Name"
                className={`block h-[21px] w-full p-0 text-center font-inter font-normal text-[15px] leading-[21px] ${secondaryTextClass} ${secondaryPlaceholderClass} bg-transparent outline-none`}
              /></PortfolioField>
            ) : (
              <p className={`m-0 w-full text-center font-inter font-normal text-[15px] leading-[21px] ${secondaryTextClass}`}>
                {safeStr(localDisplay) || "Your Name"}
              </p>
            )}
          </div>
        </div>

        <div className="w-full max-w-[276px] flex items-center justify-center">
          {editable ? (
            showAddLink ? (
              <LinkPicker onAddLinkClick={onAddLinkClick} value={linksValue} onChange={onChangeLinks} bannerIsDark={bannerIsDark} />
            ) : null
          ) : (
            <div className="flex items-center justify-center gap-[15px]">
              {activeLinks.map((l) => (
                <a
                  key={l.key}
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    onSocialLinkClick?.({
                      key: l.key,
                      label: l.key,
                      url: l.url,
                    })
                  }
                  aria-label={iconLabelForKey(l.key)}
                  className={[
                    "flex h-[22px] w-[22px] shrink-0 items-center justify-center cursor-pointer [&_svg]:!h-[22px] [&_svg]:!w-[22px]",
                    primarySocialIconClass,
                  ].join(" ")}
                >
                  <IconForKey k={l.key} className="h-[22px] w-[22px]" />
                </a>
              ))}
            </div>
          )}
        </div>

        {editable ? (
          showMerchTag ? (
            <div className={`relative z-[20] w-[276px] flex justify-center has-[[data-merch-dropdown]]:z-[40] ${merchTagSizeClass}`}>
              <MerchTagPicker
                maxTags={8}
                maxRows={4}
                onMerchClick={onMerchClick}
                value={merchTags}
                onChange={onChangeMerchTags}
                isDarkBanner={bannerIsDark}
              />
            </div>
          ) : null
        ) : (
          <div className="w-full max-w-[276px] flex flex-wrap justify-center gap-[6px]">
            {(Array.isArray(merchTags) ? merchTags : []).slice(0, 8).map((t) => (
              <div
                key={t}
                className={[
                  "flex h-[24px] items-center justify-center rounded-full border border-[0.5px] px-[14px] py-[7px]",
                  bannerIsDark ? "border-white/30" : "border-[#A5A5A5]/50",
                ].join(" ")}
                style={{
                  backgroundColor: bannerIsDark
                    ? "rgba(255, 255, 255, 0.1)"
                    : "transparent",
                }}
              >
                <span
                  className={[
                    "font-inter font-normal text-[14px] leading-[150%]",
                    primaryTextClass,
                  ].join(" ")}
                >
                  {safeStr(t)}
                </span>
              </div>
            ))}
          </div>
        )}

        {showPrevVendsSection ? (
          <div className="relative z-[10] w-full max-w-[276px] flex flex-col items-center gap-[8px]">
            <p className={`m-0 w-full text-center font-inter font-normal text-[15px] leading-[140%] ${secondaryTextClass}`}>
              Previous Vends
            </p>

            <div className="w-full flex flex-col items-center gap-[4px]">
              {localPrevVends.map((value, i) => (
                <PreviousVend key={i} value={value} editable={editable} textClassName={primaryTextClass}
                  onChange={(next) => pushPrevVends(localPrevVends.map((item, index) => index === i ? next : item))}
                  onDelete={() => deleteVendAt(i)} />
              ))}
            </div>

            {editable && localPrevVends.length < 4 ? (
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
                placeholder={localPrevVends.length > 0 ? "Type an event..." : "Vended Event 2026"}
                className={`w-full text-center font-inter font-normal text-[15px] leading-[140%] ${secondaryTextClass} ${secondaryPlaceholderClass} bg-transparent outline-none`}
              />
            ) : null}
          </div>
        ) : null}

        <div className="w-full max-w-[276px] flex flex-col items-center gap-[4px]">
          <div className="flex justify-center">
            <PortfolioField label="location" editable={editable} isDark={bannerIsDark} visible={showLocation} onVisibilityChange={onChangeShowLocation}><div className="flex h-[21px] items-center gap-[5px]">
              <div className={`w-[12px] h-[12px] flex items-center justify-center ${secondaryTextClass}`}>
                <LocationIcon className="w-[12px] h-[12px]" />
              </div>

              {editable ? (
                <input
                  value={localLocation}
                  onChange={(e) => {
                    setLocalLocation(e.target.value)
                    onChangeLocationText?.(e.target.value)
                  }}
                  placeholder="City, State"
                  size={Math.max(localLocation.length || 0, 8)}
                  className={`block h-[21px] w-auto p-0 text-center font-inter font-normal text-[15px] leading-[21px] ${secondaryTextClass} ${secondaryPlaceholderClass} bg-transparent outline-none`}
                />
              ) : (
                <span className={`font-inter font-normal text-[15px] leading-[21px] ${secondaryTextClass}`}>
                  {safeStr(localLocation)}
                </span>
              )}
            </div></PortfolioField>
          </div>

          <PortfolioField label="email" editable={editable} isDark={bannerIsDark} visible={showEmail} onVisibilityChange={onChangeShowEmail}>
            {!editable && publicEmailSlot !== undefined ? (
              <div className={`font-inter text-[15px] leading-[21px] ${secondaryTextClass}`}>{publicEmailSlot}</div>
            ) : editable ? (
              <input
                value={localEmail}
                onChange={(e) => {
                  setLocalEmail(e.target.value)
                  onChangeEmail?.(e.target.value)
                }}
                placeholder="myemailaddress@konfolio.com"
                className={`block h-[21px] w-full p-0 text-center font-inter font-normal text-[15px] leading-[21px] ${secondaryTextClass} ${secondaryPlaceholderClass} bg-transparent outline-none`}
              />
            ) : (
              <p className={`m-0 w-full text-center font-inter font-normal text-[15px] leading-[21px] ${secondaryTextClass}`}>
                {safeStr(localEmail)}
              </p>
            )}
          </PortfolioField>
        </div>
      </div>

      {editable ? (
        <div
          className="sticky bottom-0 z-[30] flex w-full max-w-[276px] items-center justify-center gap-[10px] pt-[10px] pb-[30px] lg:pb-[40px]"
          style={{ backgroundColor: localBanner }}
        >
          <SecondaryButton
            onClick={onPublish}
            className={
              bannerIsDark
                ? "text-white border-white"
                : "text-[#262626] border-[#262626]"
            }
          >
            {publishLabel}
          </SecondaryButton>

          <button
            type="button"
            aria-label="Open preview"
            onClick={onOpenPreview}
            className={[
              "w-[30px] h-[30px] rounded-full flex items-center justify-center cursor-pointer border",
              bannerIsDark ? "border-white" : "border-[#262626]",
            ].join(" ")}
          >
            <OpenTabIcon
              className={[
                "w-[16px] h-[16px]",
                bannerIsDark ? "[&_path]:stroke-white" : "[&_path]:stroke-[#262626]",
              ].join(" ")}
            />
          </button>
        </div>
      ) : null}
    </aside>
  )
}