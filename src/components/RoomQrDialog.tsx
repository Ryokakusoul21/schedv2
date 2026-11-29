import { Dialog } from './Dialog'
import { QrPanel } from './RoomExtras'
import { useRefreshCampus } from '../hooks/useCampus'
import type { Room } from '../hooks/useStaffData'

export function RoomQrDialog({ room, onClose }: { room: Room; onClose: () => void }) {
  const refresh = useRefreshCampus()
  return <Dialog title={`Room QR code · ${room.code}`} onClose={onClose}>
    <p className="mb-5 text-sm text-ink-soft">{room.name}. Print this code and place it outside the room.</p>
    <QrPanel room={room} onChanged={refresh} />
  </Dialog>
}
