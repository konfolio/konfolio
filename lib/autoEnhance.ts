// lib/autoEnhance.ts
// Auto-enhance in the spirit of the iOS Photos magic wand:
// analyze a downscaled copy of the image, then nudge light, color and
// white balance toward a balanced target.

import { temperatureForCast } from "@/lib/whiteBalance"

export type AutoEnhanceResult = {
  brightness: number // slider 0–100 (50 = unchanged)
  contrast: number
  saturation: number
  temperature: number
}

const NEUTRAL: AutoEnhanceResult = { brightness: 50, contrast: 50, saturation: 50, temperature: 50 }
// Used if the pixels can't be read (e.g. image host blocks CORS)
const GENTLE: AutoEnhanceResult = { brightness: 53, contrast: 56, saturation: 60, temperature: 50 }

// How much of the "ideal" correction to apply (iOS is subtle)
const STRENGTH = 0.6

// Long side of the analysis copy; 64px is plenty for stats and stays fast
const ANALYSIS_SIZE = 64

// Minimum neutral pixels needed to trust the white-balance estimate
const MIN_GRAY_PIXELS = 20

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

function partial(multiplier: number) {
  return 1 + (multiplier - 1) * STRENGTH
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = "anonymous" // needed to read pixels from remote hosts
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

export async function computeAutoEnhance(src: string): Promise<AutoEnhanceResult> {
  try {
    const img = await loadImage(src)

    const scale = Math.min(1, ANALYSIS_SIZE / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * scale))
    const h = Math.max(1, Math.round(img.naturalHeight * scale))

    const canvas = document.createElement("canvas")
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) return GENTLE

    ctx.drawImage(img, 0, 0, w, h)
    const { data } = ctx.getImageData(0, 0, w, h) // throws if CORS-blocked

    // Tone + color stats
    let sumL = 0
    let sumL2 = 0
    let sumS = 0
    let n = 0

    // White-balance stats ("gray world": neutral-ish pixels should average to gray)
    let sumR = 0
    let sumB = 0
    let grayN = 0

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue // skip transparent pixels

      const r = data[i] / 255
      const g = data[i + 1] / 255
      const b = data[i + 2] / 255

      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b // perceived luminance
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      const s = max === 0 ? 0 : (max - min) / max

      sumL += l
      sumL2 += l * l
      sumS += s
      n++

      // Skip deep shadows, blown highlights and vivid colors: they'd skew the cast estimate
      if (l > 0.15 && l < 0.85 && s < 0.6) {
        sumR += r
        sumB += b
        grayN++
      }
    }

    if (!n) return NEUTRAL

    const mean = sumL / n
    const std = Math.sqrt(Math.max(0, sumL2 / n - mean * mean))
    const sat = sumS / n

    // CSS filter multipliers (1 = unchanged), capped so results stay natural
    const brightnessX = clamp(partial(0.5 / Math.max(mean, 0.05)), 0.85, 1.3)
    const contrastX = clamp(partial(0.22 / Math.max(std, 0.02)), 0.95, 1.25)
    // Only boost color, and leave near-grayscale images alone
    const saturationX = sat < 0.05 ? 1 : clamp(partial(0.4 / sat), 1, 1.3)

    const temperature =
      grayN > MIN_GRAY_PIXELS ? temperatureForCast(sumR / grayN, sumB / grayN) : 50

    // Multipliers → slider scale (matches EditImagePopover's filter math)
    return {
      brightness: Math.round(clamp((brightnessX - 0.5) * 100, 0, 100)),
      contrast: Math.round(clamp((contrastX - 0.5) * 100, 0, 100)),
      saturation: Math.round(clamp(saturationX * 50, 0, 100)),
      temperature,
    }
  } catch {
    return GENTLE
  }
}