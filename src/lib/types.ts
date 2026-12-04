export type Role = 'admin' | 'registrar' | 'dept_head' | 'faculty'
/** What a signed-in user can read about people. Email addresses are NOT readable here (database rule); only the admin gets them. */
export interface Profile { id: string; full_name: string; department_id: string | null; roles: Role[]; active: boolean; email_notifications?: boolean; must_change_password?: boolean; avatar_path?: string | null }
export type AccountEmailStatus = 'pending' | 'sent' | 'delivered' | 'failed'
export interface AdminUser extends Profile { email: string | null; created_at?: string; email_status?: AccountEmailStatus | null }
export type RoomStatus = 'available' | 'occupied' | 'needs_approval' | 'unavailable'
export interface RoomNow { room_id: string; name: string; building: string; capacity: number; status: RoomStatus; free_until: string | null }
export interface FacultyDash {
  full_name: string; department: string | null
  next_booking: { id: string; room_name: string; time_range: string; status: string } | null
  bookings_count: number; awaiting_approval: number; checkin_rate: number | null
  last_photo: 'clean' | 'needs_attention' | 'unclear' | null; unread_notifications: number
}
export interface NextClass { id: string; title: string; room_name: string; time_range: string; starts_today: boolean }
export interface Booking { id: string; room_id: string; title: string; status: string; kind: string; series_id: string | null; checked_in_at: string | null; time_range: string; needs_approval: boolean; rooms?: { name: string } }
