import { useState } from 'react'
import { Check, Copy, Key } from '@phosphor-icons/react'
import { Button, Card } from './ui'

/**
 * Shows a temporary password ONCE. It is not stored anywhere we can look it up again, so if it is lost the admin issues a new one.
 */
export function TempPasswordCard({ name, password, emailedTo, onDone }: { name: string; password: string; emailedTo?: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(password); setCopied(true) } catch { setCopied(false) }
  }
  return (
    <Card className="space-y-3 border-warning p-4" >
      <div role="status" className="space-y-3">
        <div className="flex items-center gap-2 font-semibold"><Key size={22} className="text-warning" />Temporary password for {name}</div>
        <div className="select-all break-all rounded-xl bg-surface-muted px-4 py-3 text-center font-mono text-lg font-semibold tracking-wide" data-testid="temp-password">{password}</div>
        <p className="text-sm text-ink-soft">
          {emailedTo
            ? <><span className="font-semibold text-success">Emailed to {emailedTo}.</span> Shown here once as a backup if it doesn’t arrive.</>
            : <><span className="font-semibold text-ink">Not emailed. Shown only once:</span> give it to {name} privately.</>}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={() => void copy()}>{copied ? <><Check size={18} weight="bold" />Copied</> : <><Copy size={18} />Copy</>}</Button>
        <Button className="flex-1" onClick={onDone}>I’ve passed it on</Button>
      </div>
    </Card>
  )
}
