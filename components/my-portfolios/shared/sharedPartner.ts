import type { LinkPickerValue } from "@/components/my-portfolios/LinkPicker"

/** Second person on a shared (collab) portfolio */
export type SharedPartner = {
  profileImageUrl: string
  businessName: string
  displayName: string
  locationText: string
  email: string
  links: LinkPickerValue
  merchTags: string[]
  previousVends: string[]
}

const LINK_KEYS = ["website", "shop", "instagram", "x", "facebook", "tumblr", "pixiv", "bluesky"] as const

export function defaultPartner(): SharedPartner {
  return {
    profileImageUrl: "",
    businessName: "Business Name",
    displayName: "Your Name",
    locationText: "City, State",
    email: "myemailaddress@konfolio.com",
    links: {
      activeKeys: [],
      linksByKey: Object.fromEntries(LINK_KEYS.map((k) => [k, ""])),
    } as unknown as LinkPickerValue,
    merchTags: [],
    previousVends: [],
  }
}

/** Fills in anything missing from saved content */
export function normalizePartner(raw: unknown): SharedPartner {
  const base = defaultPartner()
  if (!raw || typeof raw !== "object") return base

  const p = raw as Record<string, unknown>
  const str = (v: unknown, fallback: string) => (typeof v === "string" ? v : fallback)
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((t): t is string => typeof t === "string") : [])
  const links = p.links as { activeKeys?: unknown; linksByKey?: unknown } | undefined

  return {
    profileImageUrl: str(p.profileImageUrl, base.profileImageUrl),
    businessName: str(p.businessName, base.businessName),
    displayName: str(p.displayName, base.displayName),
    locationText: str(p.locationText, base.locationText),
    email: str(p.email, base.email),
    links:
      links && Array.isArray(links.activeKeys) && links.linksByKey && typeof links.linksByKey === "object"
        ? (links as unknown as LinkPickerValue)
        : base.links,
    merchTags: strings(p.merchTags),
    previousVends: strings(p.previousVends),
  }
}