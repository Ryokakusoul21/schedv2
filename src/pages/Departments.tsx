import { useMemo, useState, type FormEvent } from 'react'
import { Archive, ArrowCounterClockwise, CaretDown, MagnifyingGlass, PencilSimple, Plus, UsersThree } from '@phosphor-icons/react'
import { useDepartmentManagement, useManageDepartmentStructure, type ManagedDepartment, type ManagedProgram } from '../hooks/useStaffData'
import { Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton } from '../components/ui'
import { Dialog } from '../components/Dialog'
import { Field, FormError, inputCls } from '../components/form'

type DialogState = { kind:'rename-department'; department:ManagedDepartment } | { kind:'archive-department'; department:ManagedDepartment } | null

function ProgramList({ department, departments, busy, onAction }: {
  department:ManagedDepartment; departments:ManagedDepartment[]; busy:boolean; onAction:(a:{action:string;department?:string;program?:string;name?:string;target?:string},done?:()=>void)=>void
}) {
  const [name,setName]=useState('')
  const [editing,setEditing]=useState<string|null>(null)
  const [draft,setDraft]=useState('')
  const [targets,setTargets]=useState<Record<string,string>>({})
  const [archiving,setArchiving]=useState<ManagedProgram|null>(null)
  const programs=department.programs??[]
  const saveName=(p:ManagedProgram)=>{
    const value=draft.trim().replace(/\s+/g,' ')
    setEditing(null)
    if(value&&value!==p.name) onAction({action:'rename_program',department:department.id,program:p.id,name:value})
  }
  const add=(event:FormEvent)=>{event.preventDefault();if(name.trim())onAction({action:'add_program',department:department.id,name:name.trim()},()=>setName(''))}
  return <div className="space-y-3 border-t border-line px-4 py-4 sm:px-5">
    {programs.length ? <ul className="space-y-2" aria-label={`${department.name} programs`}>
      {programs.map(p=><li key={p.id} className="dd-prog">
        <div className="dd-prog-name">{editing===p.id?<input autoFocus maxLength={80} className={inputCls} value={draft} onChange={e=>setDraft(e.target.value)} onBlur={()=>saveName(p)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape')setEditing(null)}} aria-label={`Rename ${p.name}`} />:<><strong className={`dd-prog-title ${p.archived?'text-ink-soft line-through':''}`}>{p.name}</strong>{p.archived&&<span className="ml-2 rounded-full bg-surface-muted px-2 py-1 text-xs text-ink-soft">Archived</span>}</>}</div>
        <div className="dd-prog-actions">
          {!p.archived&&department.active&&<>
            <Button variant="ghost" className="min-h-9 px-2 text-sm" disabled={busy} onClick={()=>{setEditing(p.id);setDraft(p.name)}}><PencilSimple size={15}/>Rename</Button>
            <label className="sr-only" htmlFor={`move-${p.id}`}>Move {p.name} to another department</label>
            <select id={`move-${p.id}`} className="dd-prog-move" value={targets[p.id]??''} onChange={e=>setTargets(x=>({...x,[p.id]:e.target.value}))} disabled={busy}>
              <option value="">Move to…</option>{departments.filter(x=>x.active&&x.id!==department.id).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            {targets[p.id]&&<Button variant="outline" className="min-h-9 px-3 text-sm" disabled={busy} onClick={()=>onAction({action:'move_program',department:department.id,program:p.id,target:targets[p.id]},()=>setTargets(x=>({...x,[p.id]:''})))}>Move</Button>}
            <Button variant="ghost" className="min-h-9 px-2 text-sm text-danger" disabled={busy} onClick={()=>setArchiving(p)}><Archive size={15}/>Archive</Button>
          </>}
          {p.archived&&department.active&&<Button variant="outline" className="min-h-9 px-3 text-sm" disabled={busy} onClick={()=>onAction({action:'restore_program',department:department.id,program:p.id})}><ArrowCounterClockwise size={15}/>Restore</Button>}
        </div>
      </li>)}
    </ul>:<p className="text-sm text-ink-soft">No programs yet.</p>}
    {department.active&&<form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
      <label className="sr-only" htmlFor={`add-program-${department.id}`}>New program name</label><input id={`add-program-${department.id}`} className={`${inputCls} min-w-0 flex-1`} value={name} onChange={e=>setName(e.target.value)} placeholder="Program name" maxLength={80} />
      <Button type="submit" variant="outline" disabled={busy||!name.trim()}><Plus size={15}/>Add program</Button>
    </form>}
    <p className="text-xs text-ink-soft">Archiving preserves the program record. Programs are not currently linked to individual schedules, bookings, or rooms.</p>
    {archiving&&<Dialog title={`Archive ${archiving.name}?`} onClose={()=>setArchiving(null)}>
      <div className="space-y-4 text-sm"><p>The program will be removed from active department lists and kept in the archive. Current schedules, bookings, and rooms are not linked to program records.</p>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={()=>setArchiving(null)}>Cancel</Button><Button variant="danger" disabled={busy} onClick={()=>onAction({action:'archive_program',department:department.id,program:archiving.id},()=>setArchiving(null))}>Archive program</Button></div>
      </div>
    </Dialog>}
  </div>
}

export default function Departments() {
  const q=useDepartmentManagement()
  const manage=useManageDepartmentStructure()
  const [name,setName]=useState('')
  const [search,setSearch]=useState('')
  const [showArchived,setShowArchived]=useState(false)
  const [dialog,setDialog]=useState<DialogState>(null)
  const [rename,setRename]=useState('')
  const all=q.data?.departments??[]
  const active=all.filter(d=>d.active)
  const totalPrograms=active.reduce((n,d)=>n+d.programs.filter(p=>!p.archived).length,0)
  const needsPrograms=active.filter(d=>!d.programs.some(p=>!p.archived)).length
  const rows=useMemo(()=>all.filter(d=>showArchived?!d.active:d.active).filter(d=>d.name.toLowerCase().includes(search.trim().toLowerCase())),[all,showArchived,search])
  const action=(a:{action:string;department?:string;program?:string;name?:string;target?:string}, done?:()=>void)=>manage.mutate(a,{onSuccess:done})
  const add=(e:FormEvent)=>{e.preventDefault();if(name.trim())action({action:'add_department',name},()=>setName(''))}
  const dep=dialog?.department
  const blockers=dep?[['Accounts',dep.accounts],['Bookings',dep.bookings],['Schedule imports',dep.schedule_imports]] as const:[]
  const mustReassign=!!dep&&(dep.rooms>0||dep.leadership_assignments>0)

  return <div className="workspace-page staff-workspace dd-page space-y-4">
    <div className="dd-head"><div><SectionTitle>Departments</SectionTitle><p className="text-sm text-ink-soft">Manage departments and their programs.</p></div></div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Department overview">
      <Card className="p-4"><span className="text-sm text-ink-soft">Active departments</span><strong className="mt-1 block text-2xl">{active.length}</strong></Card>
      <Card className="p-4"><span className="text-sm text-ink-soft">Active programs</span><strong className="mt-1 block text-2xl">{totalPrograms}</strong></Card>
      <Card className="p-4"><span className="text-sm text-ink-soft">Departments without programs</span><strong className="mt-1 block text-2xl">{needsPrograms}</strong></Card>
    </div>
    {manage.error&&<FormError error={manage.error} />}
    <div className="dd-toolbar">
      <label className="dd-search"><MagnifyingGlass size={16}/><input placeholder="Search departments…" aria-label="Search departments" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <form onSubmit={add} className="dd-add"><label className="sr-only" htmlFor="new-department-name">New department name</label><input id="new-department-name" placeholder="New department name" value={name} maxLength={80} onChange={e=>setName(e.target.value)} className={inputCls}/><Button type="submit" disabled={manage.isPending||!name.trim()}><Plus size={15}/>Add department</Button></form>
    </div>
    <div className="flex justify-end"><button type="button" className="text-sm font-medium text-primary" aria-pressed={showArchived} onClick={()=>setShowArchived(x=>!x)}>{showArchived?'Show active departments':'Show archived departments'}</button></div>
    {q.isLoading?<div className="space-y-2"><Skeleton className="h-20"/><Skeleton className="h-20"/></div>:q.isError?<ErrorState message={(q.error as Error).message} onRetry={()=>q.refetch()}/>:!rows.length?<Card><EmptyState icon={<UsersThree size={24}/>} title={search?'No departments match your search':showArchived?'No archived departments':'No departments yet'}/></Card>:
      <div className="space-y-3">{rows.map(d=><Card key={d.id} className="relative overflow-visible">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:px-5">
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className={`font-semibold ${!d.active?'text-ink-soft':''}`}>{d.name}</h2>{!d.active&&<span className="rounded-full bg-surface-muted px-2 py-1 text-xs text-ink-soft">Archived</span>}</div>
            <p className="mt-1 text-sm text-ink-soft">{d.programs.filter(p=>!p.archived).length} active {d.programs.filter(p=>!p.archived).length===1?'program':'programs'} · {d.rooms} linked {d.rooms===1?'room':'rooms'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {d.active?<>
              <Button variant="outline" className="min-h-10 px-3 text-sm" onClick={()=>{setRename(d.name);setDialog({kind:'rename-department',department:d})}}><PencilSimple size={15}/>Rename</Button>
              <Button variant="ghost" className="min-h-10 px-3 text-sm text-danger" onClick={()=>setDialog({kind:'archive-department',department:d})}><Archive size={15}/>Archive</Button>
            </>:<Button variant="outline" className="min-h-10 px-3 text-sm" disabled={manage.isPending} onClick={()=>action({action:'restore_department',department:d.id})}><ArrowCounterClockwise size={15}/>Restore</Button>}
            <details className="group relative">
              <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-surface-muted"><span>Programs</span><CaretDown size={15} className="transition-transform group-open:rotate-180"/></summary>
              <div className="fixed inset-x-3 top-28 z-40 max-h-[70vh] overflow-auto rounded-xl border border-line bg-surface shadow-soft sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[min(42rem,calc(100vw-3rem))]">
                <ProgramList department={d} departments={active} busy={manage.isPending} onAction={action}/>
              </div>
            </details>
          </div>
        </div>
      </Card>)}</div>}

    {dialog?.kind==='rename-department'&&dep&&<Dialog title="Rename department" onClose={()=>setDialog(null)}>
      <form className="space-y-4" onSubmit={e=>{e.preventDefault();action({action:'rename_department',department:dep.id,name:rename},()=>setDialog(null))}}>
        <Field label="Department name"><input className={inputCls} autoFocus maxLength={80} value={rename} onChange={e=>setRename(e.target.value)}/></Field>
        <FormError error={manage.error}/><div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={()=>setDialog(null)}>Cancel</Button><Button type="submit" disabled={manage.isPending||!rename.trim()}>Save changes</Button></div>
      </form>
    </Dialog>}
    {dialog?.kind==='archive-department'&&dep&&<Dialog title={`Archive ${dep.name}?`} onClose={()=>setDialog(null)}>
      <div className="space-y-4 text-sm"><p>Archived departments leave active setup lists. The department and its program history are retained.</p>
        <div className="rounded-lg bg-surface-muted p-3"><strong>Programs retained</strong><p className="mt-1 text-ink-soft">{dep.programs.length?dep.programs.map(p=>p.name+(p.archived?' (archived)':'')).join(' · '):'None'}</p></div>
        <div className="rounded-lg bg-surface-muted p-3"><strong>Rooms attached: {dep.rooms}</strong>{dep.room_list.length>0&&<ul className="mt-1 space-y-1 text-ink-soft">{dep.room_list.map(r=><li key={r.id}>{r.code} · {r.name}{!r.active?' (inactive)':''}</li>)}</ul>}</div>
        <dl className="grid grid-cols-2 gap-2 rounded-lg bg-surface-muted p-3">{blockers.map(([label,n])=><div key={label}><dt className="text-ink-soft">{label} retained</dt><dd className="font-semibold">{n}</dd></div>)}<div><dt className="text-ink-soft">Head assignment</dt><dd className="font-semibold">{dep.leadership_assignments}</dd></div></dl>
        {mustReassign?<p className="text-danger">Reassign the attached rooms first. Ask the Super Administrator to remove the Head assignment from the user's Edit panel.</p>:<p className="text-ink-soft">Linked accounts, bookings, and schedule imports remain attached and are not deleted.</p>}
        <FormError error={manage.error}/><div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={()=>setDialog(null)}>Cancel</Button><Button variant="danger" disabled={manage.isPending||mustReassign} onClick={()=>action({action:'archive_department',department:dep.id},()=>setDialog(null))}>Confirm archive</Button></div>
      </div>
    </Dialog>}
  </div>
}
