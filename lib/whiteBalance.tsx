// Real white balance: per-channel gains via an SVG color matrix.

const WB_RANGE = 0.16 // max channel shift at slider ends (±16%)

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

/** temperature slider 0–100 (50 = neutral) → RGB channel gains */
export function whiteBalanceGains(temperature: number) {
  const t = (clamp(temperature, 0, 100) - 50) / 50 // -1 (cool) … 1 (warm)
  return {
    r: 1 + WB_RANGE * t,
    g: 1 + WB_RANGE * 0.25 * t, // slight green lift keeps warm tones yellow, not pink
    b: 1 - WB_RANGE * t,
  }
}

/** Slider value that neutralizes a color cast (used by auto-enhance) */
export function temperatureForCast(avgR: number, avgB: number, strength = 0.6) {
  if (avgR <= 0 || avgB <= 0) return 50
  const k = avgB / avgR // >1 = image is too blue → warm it up
  const t = (k - 1) / (WB_RANGE * (k + 1))
  // Partial + capped: iOS keeps some of the scene's mood (sunsets stay warm)
  return Math.round(50 + clamp(t * strength, -0.5, 0.5) * 50)
}

/** Invisible SVG filter. Don't use display:none: filters inside it stop working in some browsers */
export function WhiteBalanceFilter({ id, temperature }: { id: string; temperature: number }) {
  const { r, g, b } = whiteBalanceGains(temperature)
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute" }}>
      <filter id={id} colorInterpolationFilters="sRGB">
        <feColorMatrix
          type="matrix"
          values={`${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0`}
        />
      </filter>
    </svg>
  )
}