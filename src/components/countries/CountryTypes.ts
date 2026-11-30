export interface ApiCountry {
  id: number
  country_name: string
  iso_code: string
  status?: boolean | number
  created_at?: string
  updated_at?: string
  deleted_at?: string | null
}
