import {
  DEFAULT_CONFIG,
  type CustomTemplateConfig,
  type CustomTemplateFiles,
} from "@/components/custom-template/customTemplateConfig"

const KEY = "konfolio:custom-templates"
type BgUrl = CustomTemplateConfig["lightBackgroundUrl"]

/** One slot per "Customized Portfolio Template" unit in the cart, keyed by index */
export type TemplateSlots = {
  count: number
  templates: Record<number, CustomTemplateConfig>
}

const EMPTY: TemplateSlots = { count: 0, templates: {} }

function read(): TemplateSlots {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as TemplateSlots) } : EMPTY
  } catch {
    return EMPTY
  }
}

function write(slots: TemplateSlots) {
  sessionStorage.setItem(KEY, JSON.stringify(slots))
}

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

// The custom-template page revokes its blob: URLs on unmount, so swap them for data URLs
async function persistentUrl(file: File | undefined, url: BgUrl, empty: BgUrl): Promise<BgUrl> {
  if (file) return fileToDataUrl(file)
  return typeof url === "string" && url.startsWith("blob:") ? empty : url
}

export function loadTemplateSlots(): TemplateSlots {
  return read()
}

export function loadCustomTemplate(slot: number): CustomTemplateConfig | null {
  return read().templates[slot] ?? null
}

// TODO: upload files to your backend and store the returned URLs instead
export async function saveCustomTemplate(slot: number, config: CustomTemplateConfig, files: CustomTemplateFiles) {
  const saved: CustomTemplateConfig = {
    ...config,
    lightBackgroundUrl: await persistentUrl(files.light, config.lightBackgroundUrl, DEFAULT_CONFIG.lightBackgroundUrl),
    darkBackgroundUrl: await persistentUrl(files.dark, config.darkBackgroundUrl, DEFAULT_CONFIG.darkBackgroundUrl),
  }
  const slots = read()
  const count = Math.max(slots.count, slot + 1)

  try {
    write({ count, templates: { ...slots.templates, [slot]: saved } })
  } catch {
    // Large backgrounds can exceed storage quota: keep the config without them
    const light = { ...saved, lightBackgroundUrl: DEFAULT_CONFIG.lightBackgroundUrl, darkBackgroundUrl: DEFAULT_CONFIG.darkBackgroundUrl }
    write({ count, templates: { ...slots.templates, [slot]: light } })
  }
}

/** Keep storage in sync with the cart quantity; drops templates in removed slots */
export function setTemplateSlotCount(count: number) {
  const slots = read()
  const templates = Object.fromEntries(
    Object.entries(slots.templates).filter(([slot]) => Number(slot) < count),
  )
  try {
    write({ count, templates })
  } catch {
    // ignore storage errors
  }
}