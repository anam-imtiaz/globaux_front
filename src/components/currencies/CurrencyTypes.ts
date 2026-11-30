export interface ApiCurrency {
  id: number
  name: string
  currency_code: string
  rate: number
  sign?: string
  status?: boolean
  created_at?: string
}

export type CurrencySortKey = 'id' | 'name' | 'currency_code' | 'rate' | 'created_at'
export type CurrencySortDir = 'asc' | 'desc'
