// Reads a schedule PDF in the browser with pdf.js (loaded only when needed) and returns one extracted page per section.
import { collectPage, readPage, type ExtractedPage } from './pdfGrid'

const MAX_PAGES = 60

export async function readSchedulePdf(file: Blob): Promise<ExtractedPage[]> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 })
  try {
    const doc = await task.promise
    if (doc.numPages > MAX_PAGES) throw new Error(`This PDF has ${doc.numPages} pages; the limit is ${MAX_PAGES}.`)
    const pages: ExtractedPage[] = []
    for (let i = 1; i <= doc.numPages; i++) pages.push(readPage(i, await collectPage(await doc.getPage(i), pdfjs.OPS)))
    return pages
  } finally {
    await task.destroy()
  }
}

// A page with words but no grid is likely a scan or photo; those still go to the AI reader.
export const looksScanned = (pages: ExtractedPage[]) => pages.every((p) => p.classes.length === 0)

// Images of chosen pages (PNG data URLs) for the side-by-side report; scale 2 keeps small print readable on paper.
export async function renderPageImages(file: Blob, pageNos: number[], scale = 2): Promise<Map<number, string>> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 })
  const out = new Map<number, string>()
  try {
    const doc = await task.promise
    for (const n of pageNos) {
      if (n < 1 || n > doc.numPages) continue
      const page = await doc.getPage(n), vp = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height)
      await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport: vp }).promise
      out.set(n, canvas.toDataURL('image/png'))
    }
  } finally {
    await task.destroy()
  }
  return out
}
