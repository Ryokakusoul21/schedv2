import { Image } from 'imagescript'
import { setTimeout as delay } from 'node:timers/promises'
import { AiUnavailable, aiConfig, askStructured, makeClient } from '../supabase/functions/_shared/ai.ts'
import { finalizeAssessment, isJpeg, PHOTO_SYSTEM, PhotoAssessment, photoSizeOk, toBase64 } from '../supabase/functions/_shared/photo.ts'
import { loadLocalAiEnv } from './load-local-ai-env.mjs'

await loadLocalAiEnv()
const client = makeClient(process.env.GEMINI_API_KEY)
const cfg = aiConfig('vision', key => process.env[key], { maxTokens: 2000, timeoutMs: 90000 })
const width = 512
const height = 384

function rectangle(image, x, y, w, h, color) {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      const i = (py * width + px) * 4
      image.bitmap[i] = color[0]
      image.bitmap[i + 1] = color[1]
      image.bitmap[i + 2] = color[2]
      image.bitmap[i + 3] = 255
    }
  }
}

async function syntheticRoom(hasTrash) {
  const image = new Image(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const grain = ((x * 13 + y * 7 + (x * y) % 19) % 11) - 5
      const wall = y < 270
      const base = wall ? [222, 222, 210] : [164, 139, 105]
      const i = (y * width + x) * 4
      image.bitmap[i] = base[0] + grain
      image.bitmap[i + 1] = base[1] + grain
      image.bitmap[i + 2] = base[2] + grain
      image.bitmap[i + 3] = 255
    }
  }

  rectangle(image, 0, 266, width, 5, [105, 88, 70])
  rectangle(image, 42, 48, 106, 92, [95, 119, 131])
  rectangle(image, 48, 54, 94, 80, [178, 209, 218])
  rectangle(image, 56, 61, 78, 4, [239, 238, 219])
  rectangle(image, 292, 46, 166, 102, [82, 102, 79])
  rectangle(image, 286, 40, 178, 7, [112, 78, 51])
  rectangle(image, 286, 148, 178, 7, [112, 78, 51])
  rectangle(image, 98, 212, 150, 15, [146, 104, 65])
  rectangle(image, 110, 227, 7, 42, [107, 76, 52])
  rectangle(image, 229, 227, 7, 42, [107, 76, 52])
  rectangle(image, 321, 212, 150, 15, [146, 104, 65])
  rectangle(image, 334, 227, 7, 42, [107, 76, 52])
  rectangle(image, 452, 227, 7, 42, [107, 76, 52])
  rectangle(image, 148, 244, 48, 8, [74, 91, 101])
  rectangle(image, 153, 252, 5, 28, [70, 78, 82])
  rectangle(image, 186, 252, 5, 28, [70, 78, 82])
  rectangle(image, 356, 244, 48, 8, [74, 91, 101])
  rectangle(image, 361, 252, 5, 28, [70, 78, 82])
  rectangle(image, 394, 252, 5, 28, [70, 78, 82])

  if (hasTrash) {
    for (let y = 303; y < 349; y++) {
      for (let x = 383; x < 431; x++) {
        const dx = (x - 407) / 24
        const dy = (y - 326) / 23
        if (dx * dx + dy * dy > 1) continue
        const crease = (x * 3 + y * 5) % 17 < 3
        const i = (y * width + x) * 4
        const shade = crease ? 126 : 238
        image.bitmap[i] = shade
        image.bitmap[i + 1] = shade
        image.bitmap[i + 2] = shade - 5
      }
    }
  }
  return await image.encodeJPEG(90)
}

const reference = await syntheticRoom(false)
if (!isJpeg(reference) || !photoSizeOk(reference)) throw new Error('Generated room reference is not a valid test JPEG.')
const cases = [
  { name: 'tidy synthetic classroom', hasTrash: false, expected: 'clean' },
  { name: 'same classroom with visible paper litter', hasTrash: true, expected: 'needs_attention' },
]
let passed = 0
let mismatches = 0
let modelFailures = 0

console.log(`Live cleanliness benchmark (${cfg.model}); synthetic illustration only; no people or faces.`)
for (const testCase of cases) {
  const photo = await syntheticRoom(testCase.hasTrash)
  if (!isJpeg(photo) || !photoSizeOk(photo)) throw new Error(`Generated test photo is invalid: ${testCase.name}`)
  let assessment
  try {
    assessment = await askStructured(client, cfg, {
      system: PHOTO_SYSTEM,
      schema: PhotoAssessment,
      content: [
        { type: 'text', text: 'Reference photo of this room in its normal tidy state:' },
        { type: 'image', source: { media_type: 'image/jpeg', data: toBase64(reference) } },
        { type: 'text', text: 'New photo taken right after the booking ended:' },
        { type: 'image', source: { media_type: 'image/jpeg', data: toBase64(photo) } },
        { type: 'text', text: 'Assess the new photo.' },
      ],
    })
  } catch (error) {
    if (!(error instanceof AiUnavailable)) throw error
    modelFailures++
    console.error(`MODEL FAILURE ${testCase.name}: ${error.reason}`)
    await delay(16000)
    continue
  }

  const final = finalizeAssessment(assessment)
  const matches = assessment.result === testCase.expected
    && assessment.is_same_room
    && !assessment.people_present
    && assessment.faces.length === 0
    && (testCase.expected !== 'needs_attention' || assessment.issues.includes('trash'))
  if (matches) passed++
  else mismatches++
  console.log(`${matches ? 'PASS' : 'ACCURACY MISMATCH'} ${testCase.name}: expected ${testCase.expected}, got ${assessment.result}; final ${final.result}; same-room=${assessment.is_same_room}; people=${assessment.people_present}; issues=${assessment.issues.join(',') || 'none'}`)
  await delay(16000)
}

console.log(`Cleanliness benchmark: ${passed}/${cases.length} exact; ${mismatches} accuracy mismatches; ${modelFailures} model/API failures.`)
if (passed !== cases.length) process.exitCode = 1
