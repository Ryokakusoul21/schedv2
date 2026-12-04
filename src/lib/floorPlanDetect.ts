export interface DetectedRoomRegion { x: number; y: number; w: number; h: number }
export interface DetectedRoomLabel { text: string; center_x: number; center_y: number; confidence: 'high' | 'medium' | 'low' }
export interface DetectedRoomSuggestion extends DetectedRoomRegion { label: string; confidence: DetectedRoomLabel['confidence'] | 'none'; roomId: string }

/** Find enclosed light regions in a line drawing. This is a geometric guess, not room-label recognition. */
export function detectEnclosedRoomRegions(rgba: Uint8ClampedArray, width: number, height: number): DetectedRoomRegion[] {
  const total = width * height
  if (width < 20 || height < 20 || rgba.length < total * 4) return []
  const walls = new Uint8Array(total)
  for (let i = 0; i < total; i++) {
    const p = i * 4
    const gray = rgba[p] * .299 + rgba[p + 1] * .587 + rgba[p + 2] * .114
    walls[i] = rgba[p + 3] > 24 && gray < 175 ? 1 : 0
  }

  // Thicken ink so narrow anti-aliased gaps do not join neighboring rooms.
  const closed = new Uint8Array(total)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let ink = 0
    for (let dy = -2; dy <= 2 && !ink; dy++) for (let dx = -2; dx <= 2; dx++) {
      const px = x + dx, py = y + dy
      if (px >= 0 && px < width && py >= 0 && py < height && walls[py * width + px]) { ink = 1; break }
    }
    closed[y * width + x] = ink
  }

  const visited = new Uint8Array(total), queue = new Int32Array(total), regions: DetectedRoomRegion[] = []
  const minArea = total * .004, maxArea = total * .3, minWidth = width * .045, minHeight = height * .045
  for (let start = 0; start < total; start++) {
    if (closed[start] || visited[start]) continue
    let head = 0, tail = 0, left = width, right = 0, top = height, bottom = 0, touchesEdge = false
    visited[start] = 1; queue[tail++] = start
    while (head < tail) {
      const index = queue[head++], x = index % width, y = Math.floor(index / width)
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) touchesEdge = true
      const add = (next: number) => { if (!closed[next] && !visited[next]) { visited[next] = 1; queue[tail++] = next } }
      if (x > 0) add(index - 1)
      if (x + 1 < width) add(index + 1)
      if (y > 0) add(index - width)
      if (y + 1 < height) add(index + width)
    }
    const boxWidth = right - left + 1, boxHeight = bottom - top + 1
    if (!touchesEdge && tail >= minArea && tail <= maxArea && boxWidth >= minWidth && boxHeight >= minHeight) {
      regions.push({ x: left / width * 1000, y: top / height * 600, w: boxWidth / width * 1000, h: boxHeight / height * 600 })
    }
  }
  return regions.sort((a, b) => a.y - b.y || a.x - b.x)
}

/** Decode an imported plan image to a bounded raster before running the detector. */
export async function detectRoomsInImage(file: Blob): Promise<DetectedRoomRegion[]> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 700 / bitmap.width, 420 / bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(20, Math.round(bitmap.width * scale))
    canvas.height = Math.max(20, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('This browser cannot read the floor plan image.')
    context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    return detectEnclosedRoomRegions(pixels.data, canvas.width, canvas.height)
  } finally { bitmap.close() }
}

const normalizeLabel = (value: string) => value.toLocaleLowerCase().replace(/[^a-z0-9]/g, '')

/** Associate each room region with the label printed inside it and only auto-suggest an exact catalog match. */
export function matchFloorPlanLabels<T extends { id: string; code: string; name: string }>(regions: DetectedRoomRegion[], labels: DetectedRoomLabel[], rooms: T[]): DetectedRoomSuggestion[] {
  const suggestions = regions.map(region => {
    const inside = labels.filter(label => {
      const x = label.center_x * 1000, y = label.center_y * 600
      return x >= region.x && x <= region.x + region.w && y >= region.y && y <= region.y + region.h
    })
    const ordered = inside.length ? inside : labels.filter(label => {
      const x = label.center_x * 1000, y = label.center_y * 600
      const dx = x - (region.x + region.w / 2), dy = y - (region.y + region.h / 2)
      return Math.hypot(dx, dy) < Math.max(region.w, region.h) * .45
    }).sort((a, b) => Math.hypot(a.center_x * 1000 - region.x - region.w / 2, a.center_y * 600 - region.y - region.h / 2) - Math.hypot(b.center_x * 1000 - region.x - region.w / 2, b.center_y * 600 - region.y - region.h / 2)).slice(0, 1)
    const label = ordered.map(item => item.text).join(' · ')
    const best = ordered.filter(item => item.confidence !== 'low').flatMap(item => {
      const text = normalizeLabel(item.text)
      const exact = rooms.filter(room => text && (text === normalizeLabel(room.code) || text === normalizeLabel(room.name)))
      const prefixes = rooms.filter(room => text && text.startsWith(normalizeLabel(room.code)))
      const longestCode = Math.max(0, ...prefixes.map(room => normalizeLabel(room.code).length))
      const codeMatches = prefixes.filter(room => normalizeLabel(room.code).length === longestCode)
      const matches = exact.length ? exact : codeMatches
      return matches.map(room => ({ room, confidence: item.confidence }))
    })
    const unique = new Map(best.map(item => [item.room.id, item]))
    const match = unique.size === 1 ? [...unique.values()][0] : undefined
    return { ...region, label, confidence: ordered.reduce<DetectedRoomSuggestion['confidence']>((value, item) => value === 'low' || item.confidence === 'low' ? 'low' : value === 'medium' || item.confidence === 'medium' ? 'medium' : 'high', ordered.length ? 'high' : 'none'), roomId: match?.room.id ?? '' }
  })
  const counts = new Map<string, number>()
  for (const suggestion of suggestions) if (suggestion.roomId) counts.set(suggestion.roomId, (counts.get(suggestion.roomId) ?? 0) + 1)
  return suggestions.map(suggestion => suggestion.roomId && (counts.get(suggestion.roomId) ?? 0) > 1 ? { ...suggestion, roomId: '' } : suggestion)
}
