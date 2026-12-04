import type { LinkPickerValue } from "@/components/my-portfolios/LinkPicker"
import type { ImageEdits } from "@/components/my-portfolios/EditImagePopover"
import type { SharedPartner } from "@/components/my-portfolios/shared/sharedPartner"

export type TemplateType = "square" | "portrait" | "shared"

export type SquareCell = {
  id: string
  src?: string
  title?: string
  description?: string
  href?: string
  edits?: ImageEdits
}

export type PortraitCell = {
  id: string
  src?: string
  title?: string
  description?: string
  href?: string
  edits?: ImageEdits
}

export type SharedCell = {
  id: string
  src?: string
  title?: string
  description?: string
  href?: string
  edits?: ImageEdits
}

export type BaseDraft = {
  id: string
  template: TemplateType
  status: "draft" | "published"
  updatedAt: number
  explore_enabled?: boolean
  thumbnail_url?: string | null
  showLocation?: boolean
  showEmail?: boolean
  partner?: SharedPartner
}

export type SquareDraft = BaseDraft & {
  template: "square"

  bannerColor: string
  backgroundColor: string
  bannerSwatches: string[]
  backgroundSwatches: string[]

  profileImageUrl: string
  businessName: string
  displayName: string
  locationText: string
  email: string

  links: LinkPickerValue
  merchTags: string[]
  previousVends: string[]

  images: SquareCell[]
}

export type PortraitDraft = BaseDraft & {
  template: "portrait"

  bannerColor: string
  backgroundColor: string
  bannerSwatches: string[]
  backgroundSwatches: string[]

  profileImageUrl: string
  businessName: string
  displayName: string
  locationText: string
  email: string

  links: LinkPickerValue
  merchTags: string[]
  previousVends: string[]

  images: PortraitCell[]
}

export type SharedDraft = BaseDraft & {
  template: "shared"

  bannerColor: string
  backgroundColor: string
  bannerSwatches: string[]
  backgroundSwatches: string[]

  profileImageUrl: string
  businessName: string
  displayName: string
  locationText: string
  email: string

  links: LinkPickerValue
  merchTags: string[]
  previousVends: string[]

  images: PortraitCell[]
}

export type KonfolioDraft = SquareDraft | PortraitDraft | SharedDraft

export type DraftPatch<T> = Partial<T> & { updatedAt?: number }