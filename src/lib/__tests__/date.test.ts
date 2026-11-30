import { defaultReportDateRange } from '../date'

describe('defaultReportDateRange', () => {
  test('runs from the 1st of the current month to the last day of next month', () => {
    expect(defaultReportDateRange(new Date(2026, 8, 25))).toEqual({
      date_from: '2026-09-01',
      date_to: '2026-10-31',
    })
  })

  test('rolls over the year in December', () => {
    expect(defaultReportDateRange(new Date(2026, 11, 10))).toEqual({
      date_from: '2026-12-01',
      date_to: '2027-01-31',
    })
  })

  test('handles a short next month (January → February)', () => {
    expect(defaultReportDateRange(new Date(2027, 0, 31))).toEqual({
      date_from: '2027-01-01',
      date_to: '2027-02-28',
    })
  })

  test('handles a leap-year February', () => {
    expect(defaultReportDateRange(new Date(2028, 0, 15)).date_to).toBe('2028-02-29')
  })
})
