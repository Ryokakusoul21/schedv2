import type { ReactNode } from 'react'

export const Svg = ({ children, className = 'h-5 w-5' }: { children: React.ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>{children}</svg>
)
const CalI = () => <Svg className="h-4 w-4"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></Svg>
const ShieldI = () => <Svg className="h-4 w-4"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" /></Svg>
const DoorI = () => <Svg className="h-4 w-4"><path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14 12v1" /></Svg>

const FEATURES = [
  { t: 'Easy room booking', I: CalI },
  { t: 'Double-booking prevention', I: ShieldI },
  { t: 'Real-time room availability', I: DoorI },
]

/** The white-card fields and button, pinned so the dark theme never changes them. */
export const authField = 'min-h-16 w-full rounded-xl border border-slate-300 !bg-white text-lg !text-slate-900 shadow-sm outline-none transition placeholder:!text-slate-400 hover:border-slate-400 focus:!border-blue-600 focus:ring-4 focus:ring-blue-600/20 [&:-webkit-autofill]:[-webkit-text-fill-color:#0f172a]'
export const authButton = 'flex min-h-16 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 text-lg font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600/40 focus:ring-offset-2 disabled:opacity-70'

/** The split sign-in layout (campus panel and white card) shared by Sign in, Forgot password and Reset password. */
export function AuthCard({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-[#FAFBFD] lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden text-white lg:flex lg:flex-col lg:px-14 lg:py-12">
        <img src="/brand/campus.png" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, rgba(10,25,80,.55), rgba(10,25,80,.93))' }} />
        <div className="absolute -bottom-40 -left-40 h-[28rem] w-[28rem] rounded-full bg-amber-400/20 blur-3xl" aria-hidden />
        <header className="relative flex items-center gap-3">
          <img src="/brand/granby-logo.png" alt="" width={64} height={64} className="h-16 w-16 drop-shadow-lg" />
          <div className="drop-shadow-[0_2px_6px_rgba(10,25,80,.8)]">
            <p className="text-base font-bold uppercase tracking-[0.12em]">AI Driven: Faculty and Room Scheduling System</p>
            <p className="text-sm font-medium text-white/90">Est. 1999</p>
          </div>
        </header>
        <div className="relative mt-auto pb-12">
          <div className="mb-5 h-0.5 w-9 bg-amber-400" />
          <h2 className="max-w-xl text-5xl font-semibold uppercase leading-[1.05] tracking-tight">Granby Colleges of Science and Technology</h2>
          <ul className="mt-9 space-y-3.5 text-sm text-white/90">
            {FEATURES.map(({ t, I }) => (
              <li key={t} className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-400/15 text-amber-300 ring-1 ring-amber-300/30"><I /></span>{t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/70">Naic, Cavite, Philippines · © {new Date().getFullYear()}</p>
      </aside>

      <main className="relative flex flex-col items-center justify-center overflow-hidden p-4" style={{ background: 'radial-gradient(60rem 40rem at 70% 20%, #E8EEFC 0%, #FAFBFD 60%)' }}>
        <div className="relative w-full max-w-[580px] overflow-hidden rounded-2xl bg-white p-8 shadow-[0_20px_50px_-12px_rgba(15,30,80,.25)] sm:p-14">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-700 via-blue-600 to-amber-400" />
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <img src="/brand/granby-logo.png" alt="Granby Colleges of Science and Technology seal" width={48} height={48} className="h-12 w-12" />
            <p className="text-xs font-semibold tracking-wide text-slate-500">GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY</p>
          </div>
          <h1 className="text-5xl font-bold text-slate-900">{title}</h1>
          {hint && <p className="mt-3 text-base text-slate-500">{hint}</p>}
          {children}
        </div>
      </main>
    </div>
  )
}
