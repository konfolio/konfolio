import { Palette } from "lucide-react"
import ImageIcon from "@/components/icons/ImageIcon"
import ShoppingBagIcon from "@/components/icons/ShoppingBagIcon"
import StorefrontIcon from "@/components/icons/StorefrontIcon"

/** Placeholder icon for an empty grid cell, based on its "Recommended" label */
export default function RecommendedIcon({ label, className = "h-[44px] w-[44px]" }: { label: string; className?: string }) {
  const l = label.toLowerCase()
  // "table" first so "Table Display or Product" gets the storefront
  if (l.includes("table")) return <StorefrontIcon className={className} />
  if (l.includes("product")) return <ShoppingBagIcon className={className} />
  if (l.includes("work")) return <Palette className={className} strokeWidth={1.5} />
  return <ImageIcon />
}