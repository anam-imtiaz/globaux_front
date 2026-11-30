export interface ApiBrandRef {
  id: number
  title: string
}

export interface ApiCountryRef {
  id: number
  country_name: string
}

export interface ApiBrandProperty {
  id: number
  title: string
  brand_id?: number | null
  /** Canonical field name returned by the API. */
  property_type?: string | null
  /** Legacy field name kept for backward compatibility with older payloads. */
  propertyType?: string | null
  property_legal_name?: string | null
  address_1?: string | null
  address_2?: string | null
  city?: string | null
  state?: string | null
  zip_code?: string | null
  country_id?: number | null
  distance_from_airport?: string | null
  status: boolean
  brand?: ApiBrandRef | null
  country?: ApiCountryRef | null
  created_at?: string
  updated_at?: string
}

export type BrandPropertyFilter = 'all' | 'active' | 'inactive'
export type BrandPropertySortKey = 'id' | 'title' | 'city' | 'status' | 'created_at'
export type BrandPropertySortDir = 'asc' | 'desc'
