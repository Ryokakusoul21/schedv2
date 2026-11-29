// Regenerates the brand images from the school's source photo (kept OUT of the shipped app in design/brand/).
//   node scripts/make-brand.mjs [path-to-source-photo]
// Cuts the round seal out with a transparent background, then writes the logo, favicon and installable-app icons.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { Image } from 'imagescript'

const SRC = process.argv[2] ?? 'design/brand/campus-photo-source.png'
// Where the seal sits in the source photo (pixels). Adjust here if a different photo is used.
// Measured from the ring's yellow-green pixels (outer-boundary circle fit: centre 639.4, 194.9, radius 163.0) plus a 2px margin.
const CX = Number(process.env.SEAL_CX ?? 639.5), CY = Number(process.env.SEAL_CY ?? 195), R = Number(process.env.SEAL_R ?? 165)

const src = await Image.decode(readFileSync(SRC))

/** Square crop around the seal, with everything outside the ring made transparent (1px antialiased edge). */
function sealCircle() {
  const side = Math.ceil(R * 2) + 2
  const x0 = Math.round(CX - side / 2), y0 = Math.round(CY - side / 2)
  const out = src.clone().crop(x0, y0, side, side)
  const c = side / 2
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const d = Math.hypot(x + 0.5 - c, y + 0.5 - c)
    const a = Math.max(0, Math.min(1, R - d + 0.5)) // 1 inside, fades over the last pixel
    out.bitmap[(y * side + x) * 4 + 3] = Math.round(a * 255)
  }
  return out
}

const seal = sealCircle()
mkdirSync('public/brand', { recursive: true })
const png = async (img, w, file) => { writeFileSync(file, await img.clone().resize(w, w).encode(3)); console.log('wrote', file, `${w}x${w}`) }

await png(seal, 128, 'public/brand/seal.png')       // top-bar logo (shown at ~32px, 128 covers 4x screens)
await png(seal, 64, 'public/favicon.png')           // browser tab
await png(seal, 192, 'public/icon-192.png')         // installable app + notifications ("any" purpose: transparent corners)
await png(seal, 512, 'public/icon-512.png')

// "Maskable" icon: phones crop it to a circle/squircle, so the seal sits inside a white square with a safe margin.
const mask = new Image(512, 512).fill(Image.rgbaToColor(255, 255, 255, 255))
const inner = seal.clone().resize(360, 360)
mask.composite(inner, 76, 76)
writeFileSync('public/icon-maskable-512.png', await mask.encode(3)); console.log('wrote public/icon-maskable-512.png 512x512')
