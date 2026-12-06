import type {
  KonfolioDraft,
  SquareCell,
  PortraitCell,
  SharedCell,
  SquareDraft,
  PortraitDraft,
  SharedDraft,
} from "@/components/my-portfolios/editor/editorTypes"
import type { LinkPickerValue } from "@/components/my-portfolios/LinkPicker"

export function emptyLinks(): LinkPickerValue {
  return {
    activeKeys: [],
    linksByKey: {
      website: "",
      shop: "",
      instagram: "",
      x: "",
      facebook: "",
      tumblr: "",
      pixiv: "",
      bluesky: "",
    },
  }
}

function makeDefaultCells(count: number) {
  return Array.from({ length: count }).map((_, i) => ({
    id: `cell-${i + 1}`,
    src: "",
    title: "Title",
    description: "Short description",
  }))
}

const makeDefaultSquareCells = (): SquareCell[] => makeDefaultCells(9)
const makeDefaultPortraitCells = (): PortraitCell[] => makeDefaultCells(8)

// Matches DEFAULT_EDITS in EditSharedImageGrid
const makeDefaultSharedCells = (): SharedCell[] =>
  makeDefaultCells(8).map((c) => ({
    ...c,
    edits: { rotate: 50, zoom: 0, brightness: 50, contrast: 50, saturation: 50, temperature: 50 },
  }))

export function createDraftFromProfile(params: {
  id: string
  template: "square" | "portrait" | "shared"
}): KonfolioDraft {
  const common = {
    id: params.id,
    status: "draft" as const,
    updatedAt: Date.now(),
    bannerColor: "#FFFFFF",
    backgroundColor: "#F7F7F7",
    bannerSwatches: [] as string[],
    backgroundSwatches: [] as string[],
    profileImageUrl: "",
    businessName: "Business Name",
    displayName: "Name",
    locationText: "City, State",
    email: "myemailaddress@konfolio.com",
    links: emptyLinks(),
    merchTags: [] as string[],
    previousVends: [] as string[],
  }

  if (params.template === "square") {
    const d: SquareDraft = { ...common, template: "square", images: makeDefaultSquareCells() }
    return d
  }

  if (params.template === "shared") {
    // `partner` stays undefined; SharedEditor fills it in
    const d: SharedDraft = { ...common, template: "shared", images: makeDefaultSharedCells() }
    return d
  }

  const d: PortraitDraft = { ...common, template: "portrait", images: makeDefaultPortraitCells() }
  return d
}