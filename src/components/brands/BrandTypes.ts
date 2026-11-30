export interface ApiBrand {
  id: number
  name: string
  title: string
  parent_id: number | null
  parent?: ApiBrand
  status: boolean
  created_at?: string
}
