import { parseGroupedResponse } from '../AccountTypes'

describe('parseGroupedResponse', () => {
  test('maps each associate group to its accounts with derived associate_id', () => {
    const raw = {
      'Ada Lovelace': {
        accounts: [
          { lead_id: 1, user_id: 5, company_title: 'Acme', do_not_call: false, last_updated: '2026-01-01', status_title: 'Active', status_color_code: '#0f0', archive: false },
          { lead_id: 2, user_id: 5, company_title: 'Beta Co', do_not_call: true, last_updated: '2026-01-02', status_title: 'Prospect', status_color_code: '#f0f', archive: false },
        ],
      },
      'Grace Hopper': {
        accounts: [
          { lead_id: 3, user_id: 9, company_title: 'Gamma Inc', do_not_call: false, last_updated: '2026-01-03', status_title: null, status_color_code: null, archive: true },
        ],
      },
    }

    const result = parseGroupedResponse(raw)

    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({
      associate_id: 5,
      associate_name: 'Ada Lovelace',
      leads: [
        { id: 1, company_title: 'Acme', updated_at: '2026-01-01', lead_status: { id: 0, title: 'Active', color_code: '#0f0' } },
        { id: 2, company_title: 'Beta Co', updated_at: '2026-01-02', lead_status: { id: 0, title: 'Prospect', color_code: '#f0f' } },
      ],
    })
    expect(result[1].associate_id).toBe(9)
    expect(result[1].leads[0].lead_status).toEqual({ id: 0, title: null, color_code: null })
  })

  test('defaults associate_id to 0 when the group has no accounts', () => {
    const result = parseGroupedResponse({ 'Empty Group': { accounts: [] } })
    expect(result).toEqual([{ associate_id: 0, associate_name: 'Empty Group', leads: [] }])
  })

  test('tolerates a missing accounts array on a group', () => {
    const result = parseGroupedResponse({ 'No Accounts Key': {} as any })
    expect(result).toEqual([{ associate_id: 0, associate_name: 'No Accounts Key', leads: [] }])
  })

  test('returns an empty array for an empty object', () => {
    expect(parseGroupedResponse({})).toEqual([])
  })
})
