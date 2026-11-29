// Privacy: pixelate faces (or the whole picture) BEFORE a room photo is stored, and re-encode it, which also strips
// EXIF/GPS metadata. Pixelation is used instead of a soft blur because it is not reversible.
import { Image } from 'imagescript'

export interface Box { x: number; y: number; w: number; h: number } // fractions 0..1 of the image, origin top-left

/** Clamp to the image and grow by `pad` on each side (the model's boxes are approximate). */
export function padBox(b: Box, pad = 0.4): Box | null {
  const vals = [b.x, b.y, b.w, b.h]
  if (vals.some((v) => !Number.isFinite(v)) || b.w <= 0 || b.h <= 0) return null
  const x0 = Math.max(0, b.x - b.w * pad), y0 = Math.max(0, b.y - b.h * pad)
  const x1 = Math.min(1, b.x + b.w * (1 + pad)), y1 = Math.min(1, b.y + b.h * (1 + pad))
  if (x1 <= x0 || y1 <= y0) return null
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

function pixelate(bm: Uint8ClampedArray, width: number, x0: number, y0: number, x1: number, y1: number, block: number) {
  for (let by = y0; by < y1; by += block) {
    for (let bx = x0; bx < x1; bx += block) {
      const ex = Math.min(bx + block, x1), ey = Math.min(by + block, y1)
      let r = 0, g = 0, b = 0, n = 0
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) { const i = (y * width + x) * 4; r += bm[i]; g += bm[i + 1]; b += bm[i + 2]; n++ }
      r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n)
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) { const i = (y * width + x) * 4; bm[i] = r; bm[i + 1] = g; bm[i + 2] = b }
    }
  }
}

/** In place. `whole` pixelates the entire image heavily (used when people are visible but not located). */
export function anonymize(bitmap: Uint8ClampedArray, width: number, height: number, boxes: Box[], whole: boolean): void {
  if (whole) { pixelate(bitmap, width, 0, 0, width, height, Math.max(8, Math.ceil(Math.max(width, height) / 16))); return }
  for (const b of boxes) {
    const x0 = Math.floor(b.x * width), y0 = Math.floor(b.y * height)
    const x1 = Math.min(width, Math.ceil((b.x + b.w) * width)), y1 = Math.min(height, Math.ceil((b.y + b.h) * height))
    if (x1 <= x0 || y1 <= y0) continue
    pixelate(bitmap, width, x0, y0, x1, y1, Math.max(6, Math.ceil(Math.max(x1 - x0, y1 - y0) / 8)))
  }
}

export interface Anonymized { bytes: Uint8Array; width: number; height: number }

/** Decode a JPEG, anonymize, re-encode. Throws if the bytes are not a decodable image. */
export async function anonymizeJpeg(bytes: Uint8Array, boxes: Box[], whole: boolean, quality = 85): Promise<Anonymized> {
  const img = await Image.decode(bytes)
  anonymize(img.bitmap, img.width, img.height, boxes, whole)
  return { bytes: await img.encodeJPEG(quality), width: img.width, height: img.height }
}
