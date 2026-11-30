export interface ApiExpenseType {
  id: number
  title: string
  status: boolean
  is_night: boolean
  is_meeting: boolean
  created_at?: string
}

export type ExpenseTypeSortKey = 'id' | 'title' | 'status' | 'is_night' | 'is_meeting' | 'created_at'
export type ExpenseTypeSortDir = 'asc' | 'desc'
