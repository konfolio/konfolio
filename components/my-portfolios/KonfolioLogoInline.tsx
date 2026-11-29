import Link from "next/link"

export default function KonfolioLogoInline({ color = "#262626" }: { color?: string }) {
  return (
    <Link href="/explore" aria-label="Go to Explore" className="h-[18.67px] w-[84px] cursor-pointer select-none opacity-50">
      <div
        style={{
          fontFamily: "Inknut Antiqua",
          fontWeight: 600,
          fontSize: "18.1193px",
          letterSpacing: "-0.02em",
          lineHeight: "18.67px",
          color,
          whiteSpace: "nowrap",
        }}
      >
        konfolio
      </div>
    </Link>
  )
}