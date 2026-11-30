export interface LeadAssociate {
  id: number
  user_id: number
  name: string
  role: string
  associated_accounts?: { id: number; company_title: string | null }[]
}

export interface LeadStatus {
  id: number
  title: string | null
  color_code?: string | null
}

export interface ApiLead {
  id: number
  account_name?: string | null
  company_title?: string | null
  lead_status?: LeadStatus | null
  associates?: LeadAssociate[]
  updated_at?: string | null
  created_at?: string | null
  contact_name?: string | null
  email?: string | null
  phone?: string | null
}

export interface AssociateGroup {
  associate_id: number
  associate_name: string
  leads: ApiLead[]
}

export interface ApiAccountItem {
  lead_id: number
  user_id: number
  company_title: string | null
  do_not_call: boolean
  last_updated: string | null
  status_title: string | null
  status_color_code: string | null
  archive: boolean
}

export function parseGroupedResponse(raw: Record<string, { accounts: ApiAccountItem[] }>): AssociateGroup[] {
  return Object.entries(raw).map(([name, { accounts = [] }]) => ({
    associate_id: accounts[0]?.user_id ?? 0,
    associate_name: name,
    leads: accounts.map(a => ({
      id: a.lead_id,
      company_title: a.company_title,
      updated_at: a.last_updated,
      lead_status: { id: 0, title: a.status_title, color_code: a.status_color_code },
    } as ApiLead)),
  }))
}

export interface ApiMeetingType {
  id: number
  title: string
}

export interface ApiMeeting {
  id: number
  title?: string | null
  meeting_type_id?: number | null
  meeting_type?: ApiMeetingType | string | null
  start_datetime?: string | null
  end_datetime?: string | null
  meeting_date?: string | null
  status?: string | null
  notes?: string | null
  updated_at?: string | null
  created_at?: string | null
}
