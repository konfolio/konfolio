import Link from "next/link"
import type { CustomTemplateConfig } from "@/components/custom-template/customTemplateConfig"

const TEMPLATE_NAME = "Untitled Portfolio Template"
const templateHref = (slot: number) => `/custom-template?slot=${slot}`

// TODO: map to your real config fields/labels (e.g. "Vertical, 1×1 Square")
function templateSpecs(c: CustomTemplateConfig): [string, string][] {
  return [
    ["Format", String(c.profileFormat)],
    ["Information", "Default"],
    ["Columns", String(c.columns)],
    ["Rows", String(c.rows)],
    ["Background", c.lightBackgroundUrl || c.darkBackgroundUrl ? "Yes" : "No"],
  ]
}

/** Create box until the slot has a saved template, then the summary card */
type CustomTemplateSlotProps = {
  slot: number
  template?: CustomTemplateConfig
  /** Editor URL; falls back to slot-only if not given */
  href?: string
}

export function CustomTemplateSlot({ slot, template, href }: CustomTemplateSlotProps) {
  const editHref = href ?? templateHref(slot)
  return template ? (
    <CustomTemplateSummaryCard template={template} href={editHref} />
  ) : (
    <CreateCustomTemplateCard href={editHref} />
  )
}

function CreateCustomTemplateCard({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="flex h-[60px] items-center justify-between rounded-[15px] bg-white px-5 text-body-plus text-black shadow-card transition-opacity hover:opacity-80"
    >
      <span>Create Custom Template</span>
      <ArrowRightIcon />
    </Link>
  )
}

function CustomTemplateSummaryCard({ template, href }: { template: CustomTemplateConfig; href: string }) {
  return (
    <div className="flex flex-col gap-[15px] rounded-[15px] bg-white p-5 shadow-card">
      <div className="flex items-center justify-between gap-4">
        <p className="text-body-plus text-black">{TEMPLATE_NAME}</p>
        <Link href={href} className="text-body text-[#999999] underline hover:text-black">
          Edit
        </Link>
      </div>

      <div className="flex flex-wrap items-start gap-[15px]">
        <TemplateThumbnail config={template} mode="dark" />
        <TemplateThumbnail config={template} mode="light" />
        <dl className="grid grid-cols-[110px_1fr] gap-y-1.5 text-body-plus">
          {templateSpecs(template).map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-[#999999]">{label}</dt>
              <dd className="text-black">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

function TemplateThumbnail({ config, mode }: { config: CustomTemplateConfig; mode: "light" | "dark" }) {
  const dark = mode === "dark"
  const bg = dark ? config.darkBackgroundUrl : config.lightBackgroundUrl

  return (
    <div
      aria-hidden="true"
      className={`flex h-[115px] w-[160px] shrink-0 overflow-hidden rounded-[5px] bg-cover bg-center ${
        dark ? "bg-[#262626]" : "border border-[#E5E5E5] bg-white"
      }`}
      style={bg ? { backgroundImage: `url(${bg})` } : undefined}
    >
      {/* Profile sidebar */}
      <div className={`flex w-[27%] flex-col items-center gap-1 pt-8 ${dark ? "bg-[#1F1F1F]" : "bg-[#FAFAFA]"}`}>
        <div className={`size-[22px] rounded-[3px] ${dark ? "bg-white/80" : "bg-[#E5E5E5]"}`} />
        <div className={`h-[2px] w-[20px] rounded-full ${dark ? "bg-white/50" : "bg-black/30"}`} />
      </div>
      {/* Portfolio grid */}
      <div
        className="grid flex-1 gap-[3px] p-[3px]"
        style={{
          gridTemplateColumns: `repeat(${config.columns}, 1fr)`,
          gridTemplateRows: `repeat(${config.rows}, 1fr)`,
        }}
      >
        {Array.from({ length: config.columns * config.rows }, (_, i) => (
          <div
            key={i}
            className={`rounded-[2px] border ${dark ? "border-white/10 bg-white/5" : "border-black/5 bg-black/[0.03]"}`}
          />
        ))}
      </div>
    </div>
  )
}

function ArrowRightIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12h16M14 6l6 6-6 6" />
    </svg>
  )
}