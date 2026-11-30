'use client'

import { useCallback, useEffect, useState } from 'react'
import { Tag, MapPin, AlertCircle, Save, GitBranch, Building2, FileText, Map, Hash, Globe, Plane } from 'lucide-react'
import clsx from 'clsx'
import { API_BASE, getToken } from '@/lib/auth'
import type { ApiBrandProperty } from './BrandPropertyTypes'

interface ApiBrand {
  id: number
  title: string
}

interface ApiCountry {
  id: number
  country_name: string
}

interface Props {
  property?: ApiBrandProperty
  onSuccess: (saved: ApiBrandProperty) => void
  onCancel: () => void
}

export default function BrandPropertyForm({ property, onSuccess, onCancel }: Props) {
  const isEdit = property != null

  const [title, setTitle] = useState(property?.title ?? '')
  const [brandId, setBrandId] = useState<string>(property?.brand_id == null ? '' : String(property.brand_id))
  const [propertyType, setPropertyType] = useState(property?.property_type ?? property?.propertyType ?? '')
  const [propertyLegalName, setPropertyLegalName] = useState(property?.property_legal_name ?? '')
  const [address1, setAddress1] = useState(property?.address_1 ?? '')
  const [address2, setAddress2] = useState(property?.address_2 ?? '')
  const [city, setCity] = useState(property?.city ?? '')
  const [state, setState] = useState(property?.state ?? '')
  const [zipCode, setZipCode] = useState(property?.zip_code ?? '')
  const [countryId, setCountryId] = useState<string>(property?.country_id == null ? '' : String(property.country_id))
  const [distanceFromAirport, setDistanceFromAirport] = useState(property?.distance_from_airport ?? '')
  const [status, setStatus] = useState<boolean>(property?.status ?? true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [allBrands, setAllBrands] = useState<ApiBrand[]>([])
  const [brandsLoading, setBrandsLoading] = useState(true)
  const [allCountries, setAllCountries] = useState<ApiCountry[]>([])
  const [countriesLoading, setCountriesLoading] = useState(true)

  const fetchBrands = useCallback(async () => {
    setBrandsLoading(true)
    try {
      const token = getToken()
      const params = new URLSearchParams({ per_page: '1000', sort_by: 'title', sort_dir: 'asc' })
      const res = await fetch(`${API_BASE}/api/brands?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) return
      const data = await res.json()
      const list: ApiBrand[] = Array.isArray(data) ? data : (data.brands ?? data.data ?? [])
      setAllBrands(Array.isArray(list) ? list : [])
    } catch {
      // brand list is optional — proceed without it
    } finally {
      setBrandsLoading(false)
    }
  }, [])

  const fetchCountries = useCallback(async () => {
    setCountriesLoading(true)
    try {
      const token = getToken()
      const params = new URLSearchParams({ per_page: '1000', sort_by: 'country_name', sort_dir: 'asc' })
      const res = await fetch(`${API_BASE}/api/countries?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) return
      const data = await res.json()
      const list: ApiCountry[] = Array.isArray(data) ? data : (data.countries ?? data.data ?? [])
      setAllCountries(Array.isArray(list) ? list : [])
    } catch {
      // country list is optional — proceed without it
    } finally {
      setCountriesLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchBrands()
    fetchCountries()
  }, [fetchBrands, fetchCountries])

  const inputCls = 'w-full pl-8 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all'
  const selectCls = 'w-full pl-8 pr-3 h-10 text-[13px] border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all appearance-none'
  const labelCls = 'block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5'
  const sectionCls = 'text-[11px] font-bold text-slate-400 uppercase tracking-widest pt-1 pb-0.5 border-b border-slate-100'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const body = {
      title,
      brand_id: brandId === '' ? null : Number(brandId),
      property_type: propertyType || null,
      property_legal_name: propertyLegalName || null,
      address_1: address1 || null,
      address_2: address2 || null,
      city: city || null,
      state: state || null,
      zip_code: zipCode || null,
      country_id: countryId === '' ? null : Number(countryId),
      distance_from_airport: distanceFromAirport || null,
      status,
    }

    try {
      const token = getToken()
      const url = isEdit
        ? `${API_BASE}/api/brand-properties/${property!.id}`
        : `${API_BASE}/api/brand-properties`
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.message ?? `Failed to ${isEdit ? 'update' : 'create'} brand property.`)
        return
      }
      onSuccess(data.brand_property ?? data.brandProperty ?? data.property ?? data)
    } catch {
      setError('Unable to reach the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3">
          <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
          <p data-testid="brand-property-error" className="text-[13px] text-red-700 leading-snug">{error}</p>
        </div>
      )}

      {/* ── Basic Information ── */}
      <p className={sectionCls}>Basic Information</p>

      {/* Property Title */}
      <div>
        <label className={labelCls}>Property Title <span className="text-red-400">*</span></label>
        <div className="relative">
          <Tag size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="brand-property-title"
            required
            type="text"
            maxLength={150}
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="e.g. Grand Hyatt Dubai"
            className={inputCls}
          />
        </div>
      </div>

      {/* Brand */}
      <div>
        <label className={labelCls}>Brand</label>
        <div className="relative">
          <GitBranch size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <select
            data-testid="brand-property-brand_id"
            value={brandId}
            onChange={e => setBrandId(e.target.value)}
            disabled={brandsLoading}
            className={clsx(selectCls, brandsLoading && 'opacity-60 cursor-not-allowed')}
          >
            <option value="">— Select a brand —</option>
            {allBrands.map(b => (
              <option key={b.id} value={b.id}>{b.title}</option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Property Details ── */}
      <p className={sectionCls}>Property Details</p>

      {/* Property Type */}
      <div>
        <label className={labelCls}>Property Type</label>
        <div className="relative">
          <Building2 size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="brand-property-property_type"
            type="text"
            value={propertyType}
            onChange={e => setPropertyType(e.target.value)}
            placeholder="e.g. Hotel, Resort, Motel"
            className={inputCls}
          />
        </div>
      </div>

      {/* Property Legal Name */}
      <div>
        <label className={labelCls}>Property Legal Name</label>
        <div className="relative">
          <FileText size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="brand-property-property_legal_name"
            type="text"
            value={propertyLegalName}
            onChange={e => setPropertyLegalName(e.target.value)}
            placeholder="Legal registered name"
            className={inputCls}
          />
        </div>
      </div>

      {/* ── Address ── */}
      <p className={sectionCls}>Address</p>

      {/* Address 1 */}
      <div>
        <label className={labelCls}>Address 1</label>
        <div className="relative">
          <MapPin size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="brand-property-address_1"
            type="text"
            value={address1}
            onChange={e => setAddress1(e.target.value)}
            placeholder="Street address"
            className={inputCls}
          />
        </div>
      </div>

      {/* Address 2 */}
      <div>
        <label className={labelCls}>Address 2</label>
        <div className="relative">
          <MapPin size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="brand-property-address_2"
            type="text"
            value={address2}
            onChange={e => setAddress2(e.target.value)}
            placeholder="Suite, unit, floor, etc."
            className={inputCls}
          />
        </div>
      </div>

      {/* City / State row */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>City</label>
          <div className="relative">
            <Map size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              data-testid="brand-property-city"
              type="text"
              value={city}
              onChange={e => setCity(e.target.value)}
              placeholder="City"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>State</label>
          <div className="relative">
            <Map size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              data-testid="brand-property-state"
              type="text"
              value={state}
              onChange={e => setState(e.target.value)}
              placeholder="State / Province"
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* Zip Code */}
      <div>
        <label className={labelCls}>Zip Code</label>
        <div className="relative">
          <Hash size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="brand-property-zip_code"
            type="text"
            value={zipCode}
            onChange={e => setZipCode(e.target.value)}
            placeholder="Postal / ZIP code"
            className={inputCls}
          />
        </div>
      </div>

      {/* Country */}
      <div>
        <label className={labelCls}>Country</label>
        <div className="relative">
          <Globe size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <select
            data-testid="brand-property-country_id"
            value={countryId}
            onChange={e => setCountryId(e.target.value)}
            disabled={countriesLoading}
            className={clsx(selectCls, countriesLoading && 'opacity-60 cursor-not-allowed')}
          >
            <option value="">— Select a country —</option>
            {allCountries.map(c => (
              <option key={c.id} value={c.id}>{c.country_name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Distance from Airport */}
      <div>
        <label className={labelCls}>Distance from Airport</label>
        <div className="relative">
          <Plane size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="brand-property-distance_from_airport"
            type="text"
            value={distanceFromAirport}
            onChange={e => setDistanceFromAirport(e.target.value)}
            placeholder="e.g. 12 km from JFK"
            className={inputCls}
          />
        </div>
      </div>

      {/* ── Status ── */}
      <p className={sectionCls}>Status</p>

      <div>
        <label className={labelCls}>Status</label>
        <div className="flex gap-3">
          <button
            type="button"
            data-testid="brand-property-status-active"
            onClick={() => setStatus(true)}
            className={clsx(
              'flex-1 h-10 rounded-lg text-[13px] font-medium border transition-all',
              status
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700'
            )}
          >
            Active
          </button>
          <button
            type="button"
            data-testid="brand-property-status-inactive"
            onClick={() => setStatus(false)}
            className={clsx(
              'flex-1 h-10 rounded-lg text-[13px] font-medium border transition-all',
              status
                ? 'bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700'
                : 'bg-slate-500 border-slate-500 text-white'
            )}
          >
            Inactive
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
        <button
          type="button"
          data-testid="brand-property-cancel"
          onClick={onCancel}
          disabled={loading}
          className="px-5 h-10 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-100 transition-all disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="brand-property-submit"
          disabled={loading}
          className="flex items-center gap-2 px-6 h-10 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-blue-200 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Save size={14} />
          )}
          {isEdit ? 'Save Changes' : 'Add Property'}
        </button>
      </div>
    </form>
  )
}
