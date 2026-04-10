/**
 * TfL-style roundel: ring + horizontal bar (same geometry as hub menu).
 * Used by `menuRoundel.ts` and `scripts/generate-app-icon.ts` for the app pack icon.
 */
export const ROUNDEL = {
  rOuterFactor: 0.34,
  rInnerFactor: 0.2,
  barHFactor: 0.14,
  hex: {
    bg: '#000000',
    ring: '#e8e8e8',
    bar: '#ffffff',
  },
} as const

/** sRGB 0–255 for PNG / tooling */
export function sampleRoundelRgb(
  x: number,
  y: number,
  w: number,
  h: number
): [number, number, number] {
  const { rOuterFactor, rInnerFactor, barHFactor } = ROUNDEL
  const cx = w / 2
  const cy = h / 2
  const rOuter = h * rOuterFactor
  const rInner = h * rInnerFactor
  const barH = h * barHFactor
  const barY = (h - barH) / 2
  const sx = x + 0.5
  const sy = y + 0.5
  const d = Math.hypot(sx - cx, sy - cy)
  if (sy >= barY && sy < barY + barH) return [255, 255, 255]
  if (d <= rOuter && d > rInner) return [232, 232, 232]
  return [0, 0, 0]
}
