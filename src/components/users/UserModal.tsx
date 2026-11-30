export type UserStatus = 'active' | 'inactive'

export interface ApiUser {
  id: number
  first_name: string
  last_name: string
  username: string
  email: string
  role_id?: number
  status: UserStatus
  created_at?: string
}
