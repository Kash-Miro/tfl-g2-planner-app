import {
  EvenAppBridge,
  ImageRawDataUpdate,
  ImageRawDataUpdateResult,
} from '@evenrealities/even_hub_sdk'
import { ROUNDEL } from './roundelSpec'

/** Matches ImageContainerProperty width/height (20–200 × 20–100 per Even docs). */
export const MENU_ROUNDEL_SIZE = 40
export const MENU_ROUNDEL_CONTAINER_ID = 3
export const MENU_ROUNDEL_NAME = 'menu-roundel'

/**
 * TfL-style roundel: ring + horizontal bar. Bright greys so 4-bit green readout stays visible.
 * Geometry matches {@link ROUNDEL} (same as app icon).
 */
function drawRoundel(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = ROUNDEL.hex.bg
  ctx.fillRect(0, 0, w, h)

  const cx = w / 2
  const cy = h / 2
  const rOuter = h * ROUNDEL.rOuterFactor
  const rInner = h * ROUNDEL.rInnerFactor

  ctx.fillStyle = ROUNDEL.hex.ring
  ctx.beginPath()
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2)
  ctx.arc(cx, cy, rInner, 0, Math.PI * 2, true)
  ctx.fill('evenodd')

  const barH = h * ROUNDEL.barHFactor
  const barY = (h - barH) / 2
  ctx.fillStyle = ROUNDEL.hex.bar
  ctx.fillRect(0, barY, w, barH)
}

function grey8FromCanvas(ctx: CanvasRenderingContext2D, w: number, h: number): Uint8Array {
  const { data } = ctx.getImageData(0, 0, w, h)
  const out = new Uint8Array(w * h)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i] ?? 0
    const g = data[i + 1] ?? 0
    const b = data[i + 2] ?? 0
    out[p] = Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b))
  }
  return out
}

/** Packed 4-bit grey, two pixels per byte (high nibble first), row-major. */
function packGrey4(grey8: Uint8Array): Uint8Array {
  const out = new Uint8Array(grey8.length / 2)
  for (let i = 0, j = 0; j < out.length; i += 2, j++) {
    const a = Math.min(15, Math.round(((grey8[i] ?? 0) / 255) * 15))
    const b = Math.min(15, Math.round(((grey8[i + 1] ?? 0) / 255) * 15))
    out[j] = (a << 4) | b
  }
  return out
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array | null> {
  return new Promise(resolve => {
    canvas.toBlob(blob => {
      if (!blob) {
        resolve(null)
        return
      }
      void blob.arrayBuffer().then(ab => resolve(new Uint8Array(ab)))
    }, 'image/png')
  })
}

async function sendRaw(
  bridge: EvenAppBridge,
  bytes: Uint8Array | number[]
): Promise<ImageRawDataUpdateResult> {
  const imageData = bytes instanceof Uint8Array ? Array.from(bytes) : bytes
  return bridge.updateImageRawData(
    new ImageRawDataUpdate({
      containerID: MENU_ROUNDEL_CONTAINER_ID,
      containerName: MENU_ROUNDEL_NAME,
      imageData,
    })
  )
}

export async function pushMenuRoundelBitmap(bridge: EvenAppBridge): Promise<void> {
  if (typeof document === 'undefined') return

  await new Promise<void>(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })

  const w = MENU_ROUNDEL_SIZE
  const h = MENU_ROUNDEL_SIZE
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  drawRoundel(ctx, w, h)

  const png = await canvasToPngBytes(canvas)
  if (png?.length) {
    const r = await sendRaw(bridge, png)
    if (ImageRawDataUpdateResult.isSuccess(r)) return
  }

  const grey8 = grey8FromCanvas(ctx, w, h)
  let r = await sendRaw(bridge, grey8)
  if (ImageRawDataUpdateResult.isSuccess(r)) return

  r = await sendRaw(bridge, packGrey4(grey8))
  if (!ImageRawDataUpdateResult.isSuccess(r) && import.meta.env.DEV) {
    console.warn('[menu-roundel] updateImageRawData failed:', r)
  }
}
