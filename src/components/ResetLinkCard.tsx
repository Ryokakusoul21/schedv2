import { EnvelopeSimple } from '@phosphor-icons/react'
import { Button, Card } from './ui'

/** Tells the administrator whether the temporary password email went out. The password is never shown. */
export function ResetLinkCard({ name, emailedTo, emailStatus, emailReason, onDone }: { name: string; emailedTo?: string; emailStatus?: 'pending' | 'sent' | 'delivered' | 'failed'; emailReason?: string; onDone: () => void }) {
  const sent = emailStatus === 'sent' || emailStatus === 'delivered'
  return (
    <Card className={sent ? 'space-y-3 border-success p-4' : 'space-y-3 border-warning p-4'}>
      <div role="status" className="space-y-1">
        <div className="flex items-center gap-2 font-semibold"><EnvelopeSimple size={22} className={sent ? 'text-success' : 'text-warning'} />{sent ? 'Temporary password sent' : 'Temporary password not sent'}</div>
        <p className="text-sm text-ink-soft">
          {sent ? <>{name}: <span className="break-all">{emailedTo}</span>. {emailStatus === 'delivered' ? 'Delivery confirmed.' : 'Accepted by the email provider; inbox delivery is not confirmed.'}</> : <>{name}: {emailReason ? emailReason.replaceAll('_', ' ') : emailStatus === 'pending' ? 'email is still processing' : 'email not sent'}. Try again.</>}
        </p>
      </div>
      <Button className="w-full" onClick={onDone}>Done</Button>
    </Card>
  )
}
