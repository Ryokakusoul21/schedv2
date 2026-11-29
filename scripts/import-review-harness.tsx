// Browser harness for the Stage 9 review screen: mounts ImportReview on a PDF URL with saved aliases preset (no live backend).
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { readSchedulePdf } from '../src/lib/pdfRead'
import { ImportReview, type ReviewResult } from '../src/components/ImportReview'
import type { Room } from '../src/hooks/useStaffData'
import '../src/styles/index.css'

export async function mount(url: string, rooms: Room[]) {
  const blob = await (await fetch(url)).blob()
  const file = new File([blob], 'UPDATED CLASS SCHEDULE 1ST SEM SY2627.pdf', { type: 'application/pdf' })
  const pages = await readSchedulePdf(file)
  const qc = new QueryClient()
  qc.setQueryData(['import-learning'], (window as unknown as { __learning?: unknown }).__learning ?? { aliases: [], rules: [] })
  const w = window as unknown as { __result?: ReviewResult; __prints: number }
  w.__prints = 0
  window.print = () => { w.__prints++ }
  document.getElementById('root')?.remove()
  const host = document.createElement('div'); host.id = 'root'; host.className = 'mx-auto max-w-[1800px] p-3'; document.body.appendChild(host)
  createRoot(host).render(<QueryClientProvider client={qc}><ImportReview file={file} pages={pages} rooms={rooms} onContinue={(r) => { w.__result = r }} onCancel={() => {}} /></QueryClientProvider>)
}
