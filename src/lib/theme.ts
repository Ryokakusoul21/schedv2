import { useEffect, useState } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'
const KEY = 'rw-theme'
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

/** Reads the saved preference; storage can be blocked, so default to system. */
const read = (): ThemePref => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'system' } catch { return 'system' } }
const apply = (p: ThemePref) => { document.documentElement.dataset.theme = p === 'system' ? (media().matches ? 'dark' : 'light') : p }

/** Theme preference with live system-change tracking. */
export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(read)
  useEffect(() => {
    apply(pref)
    if (pref !== 'system') return
    const m = media(), on = () => apply('system')
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [pref])
  const choose = (p: ThemePref) => { setPref(p); try { localStorage.setItem(KEY, p) } catch { /* storage blocked */ } }
  return { pref, choose }
}

/** Colour palettes (amended 2026-11-26): each only swaps primary / secondary / accent tokens; status colours stay fixed. */
export type Palette = 'navy' | 'violet' | 'emerald' | 'crimson'
export const PALETTES: { id: Palette; name: string; swatch: [string, string] }[] = [
  { id: 'navy', name: 'Navy', swatch: ['#254DDB', '#AE8332'] },
  { id: 'violet', name: 'Violet', swatch: ['#7C3AED', '#C026D3'] },
  { id: 'emerald', name: 'Emerald', swatch: ['#0F8A6A', '#B7791F'] },
  { id: 'crimson', name: 'Crimson', swatch: ['#B4233C', '#1F4E79'] },
]
const PKEY = 'rw-palette'
const readPalette = (): Palette => { try { const v = localStorage.getItem(PKEY); return PALETTES.some((p) => p.id === v) ? (v as Palette) : 'navy' } catch { return 'navy' } }

/** Per-browser palette choice, applied as html[data-palette] (also set before first paint in index.html). */
export function usePalette() {
  const [palette, setPalette] = useState<Palette>(readPalette)
  useEffect(() => { document.documentElement.dataset.palette = palette }, [palette])
  const choose = (p: Palette) => { setPalette(p); try { localStorage.setItem(PKEY, p) } catch { /* storage blocked */ } }
  return { palette, choose }
}
