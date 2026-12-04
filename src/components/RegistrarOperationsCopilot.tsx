import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { Check, ChatCircleText, PaperPlaneTilt, Sparkle, X } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'
import { callFunction } from '../lib/functions'
import { supabase } from '../lib/supabase'
import { Button } from './ui'
import type { Analytics } from '../hooks/useStaffData'

type Plan = { entity:'building'|'room'|'calendar'; action:'create'|'update'; id:string|null; title:string; patch:Record<string,unknown>; expected:Record<string,unknown>; changes:{field:string;current:string;proposed:string}[]; affected:string|null }
type Reply = { type:'answer'|'clarify'; answer?:string; question?:string } | { type:'preview'; plan:Plan }
type Turn = { role:'user'|'assistant'; text:string }

type Ctx = { analytics?: Analytics; period?:{from:string;to:string}; building?: string|null; department?: string|null }
let ctx: Ctx = {}
const listeners = new Set<() => void>()
const setCtx = (next: Ctx) => { ctx = next; listeners.forEach(l => l()) }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

/** Analytics shares its current filters with the launcher; they clear when the page closes. */
export function useRegistrarCopilotContext(next: Ctx) {
  const { analytics, period, building, department } = next
  useEffect(() => { setCtx({ analytics, period, building, department }); return () => setCtx({}) }, [analytics, period?.from, period?.to, building, department])
}

const KEY = 'registrar-copilot-open'
const readOpen = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
const saveOpen = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* storage blocked */ } }

/** Registrar-only launcher and docked panel; it drafts a single permitted change and the database write waits for confirmation. */
export function RegistrarOperationsCopilot() {
  const { analytics, period, building, department } = useSyncExternalStore(subscribe, () => ctx)
  const [open, setOpen] = useState(readOpen)
  const panel = useRef<HTMLElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const toggle = (v: boolean) => { setOpen(v); saveOpen(v); if (!v) launcher.current?.focus() }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); toggle(!open) }
      else if (e.key === 'Escape' && open) toggle(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  useEffect(() => { if (open) panel.current?.querySelector('textarea')?.focus() }, [open])
  const qc=useQueryClient()
  const [text,setText]=useState('')
  const [history,setHistory]=useState<Turn[]>([])
  const [reply,setReply]=useState<Reply|null>(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const submit=async(e:FormEvent)=>{
    e.preventDefault(); const message=text.trim(); if(!message||busy)return
    const next=[...history,{role:'user' as const,text:message}]
    setHistory(next); setText(''); setReply(null); setError(''); setBusy(true)
    try { const result=await callFunction<Reply>('registrar-operations-copilot',{message,history:history.slice(-6),from:analytics?.from??period?.from,to:analytics?.to??period?.to,building:building??null,department:department??null}); setReply(result); setHistory(x=>[...x,{role:'assistant',text:result.type==='answer'?result.answer??'':result.type==='clarify'?result.question??'':'Change preview ready.'}]) }
    catch(e){setError((e as Error).message||'Copilot request failed.')} finally{setBusy(false)}
  }
  const apply=async()=>{
    if(reply?.type!=='preview'||busy)return
    setBusy(true);setError('')
    try{
      const {plan}=reply
      const {error:rpcError}=await supabase.rpc('registrar_apply_copilot_change',{p_entity:plan.entity,p_action:plan.action,p_id:plan.id,p_patch:plan.patch,p_expected:plan.expected})
      if(rpcError)throw rpcError
      for(const key of ['buildings','rooms','floors','calendar','registrar-dash','analytics']) await qc.invalidateQueries({queryKey:[key]})
      setHistory(x=>[...x,{role:'assistant',text:`Saved ${plan.title}.`}]);setReply(null)
    }catch(e){setError((e as Error).message||'The change could not be saved. Review the current record and try again.')}finally{setBusy(false)}
  }
  return <>
  <section ref={panel} hidden={!open} className="copilot-panel" role="dialog" aria-modal="false" aria-labelledby="registrar-copilot-title"><div className="copilot-body">
    <div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Sparkle size={18} weight="fill" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1"><h2 id="registrar-copilot-title" className="font-semibold">Ask or make a change</h2><p className="mt-1 text-sm text-ink-soft">Ask about room use, or request one building, room, or calendar update.</p></div>
      <button type="button" className="text-ink-soft" aria-label="Close Registrar copilot" onClick={()=>toggle(false)}><X size={18}/></button>
    </div>
    {history.length>0&&<ol className="my-4 max-h-48 space-y-2 overflow-auto text-sm" aria-live="polite">{history.slice(-6).map((m,i)=><li key={`${i}-${m.role}`} className={m.role==='user'?'text-right':''}><span className="inline-block max-w-[90%] rounded-lg bg-surface-muted px-3 py-2">{m.text}</span></li>)}</ol>}
    {reply?.type==='preview'&&<div className="my-4 rounded-lg border border-line bg-surface-muted p-3" aria-label="Change preview">
      <div className="mb-2 flex items-center justify-between gap-2"><strong className="text-sm">Review {reply.plan.action}: {reply.plan.title}</strong><button type="button" className="text-ink-soft" aria-label="Cancel change" onClick={()=>setReply(null)}><X size={18}/></button></div>
      <dl className="space-y-2">{reply.plan.changes.map(row=><div key={row.field} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-x-2 text-sm"><dt className="font-medium">{row.field}</dt><dd className="break-words"><span className="text-ink-soft">{row.current}</span><span aria-hidden="true"> → </span><strong>{row.proposed}</strong></dd></div>)}</dl>
      {reply.plan.affected&&<p className="mt-3 border-t border-line pt-3 text-sm text-warning">{reply.plan.affected}</p>}
      {reply.plan.entity==='room'&&<p className="mt-2 text-xs text-ink-soft">Room capacity stays fixed at 55.</p>}
      <div className="mt-3 flex justify-end gap-2"><Button variant="ghost" disabled={busy} onClick={()=>setReply(null)}>Cancel</Button><Button disabled={busy} onClick={apply}><Check size={15}/>{busy?'Saving…':'Confirm and save'}</Button></div>
    </div>}
    {error&&<p className="my-3 text-sm text-danger" role="alert">{error}</p>}
    <form onSubmit={submit} className="mt-4 flex items-end gap-2"><label className="sr-only" htmlFor="registrar-copilot-input">Ask a question or describe one change</label><textarea id="registrar-copilot-input" className="min-h-11 min-w-0 flex-1 resize-y rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-primary" rows={2} maxLength={500} value={text} onChange={e=>setText(e.target.value)} placeholder="For example: Add a projector to GA-310" disabled={busy} />
      <Button type="submit" aria-label="Send request" disabled={busy||!text.trim()}><PaperPlaneTilt size={16} weight="fill"/>{busy?'Working…':'Ask'}</Button></form>
    <p className="mt-2 text-xs text-ink-soft">Changes are previewed before saving. Department leadership and room capacity cannot be changed here.</p>
  </div></section>
  <button ref={launcher} type="button" className="copilot-launcher" aria-expanded={open}
    aria-label={open?'Close Registrar copilot':'Open Registrar copilot (Ctrl+K)'} title="Registrar copilot (Ctrl+K)" onClick={()=>toggle(!open)}>
    {open?<X size={26} weight="bold"/>:<ChatCircleText size={26} weight="bold"/>}
  </button>
  </>
}
