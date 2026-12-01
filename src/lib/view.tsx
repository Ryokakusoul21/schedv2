import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './auth'

/** Roles stack, so a user may switch which role's workspace they are looking at. Purely a UI choice:
 *  every action is still authorised on the server by the user's real roles. */
export type View = 'dept_head' | 'registrar' | 'admin' | 'faculty'
export const viewLabel: Record<View, string> = { dept_head: 'Head of Department', registrar: 'Registrar', admin: 'Super Administrator', faculty: 'Faculty' }

interface ViewState { views: View[]; view: View; setView: (v: View) => void }
const Ctx = createContext<ViewState>({ views: [], view: 'faculty', setView: () => {} })
export const useView = () => useContext(Ctx)

const KEY = 'rw-view'
const read = () => { try { return localStorage.getItem(KEY) } catch { return null } }
const write = (v: string) => { try { localStorage.setItem(KEY, v) } catch { /* storage blocked */ } }

export function ViewProvider({ children }: { children: ReactNode }) {
  const { has } = useAuth()
  const [stored, setStored] = useState(read)
  const views = useMemo<View[]>(() => {
    const v: View[] = []
    if (has('dept_head')) v.push('dept_head')
    if (has('registrar')) v.push('registrar')
    if (has('admin')) v.push('admin')
    // A Head of Department already has every Faculty ability inside their own workspace.
    if (has('faculty') && !has('dept_head')) v.push('faculty')
    return v
  }, [has])
  const view = (views.find((x) => x === stored) ?? views[0] ?? 'faculty') as View
  const setView = (v: View) => { write(v); setStored(v) }
  return <Ctx.Provider value={{ views, view, setView }}>{children}</Ctx.Provider>
}
