import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import BookingReportTable from '../BookingReportTable'
import BrandReportTable from '../BrandReportTable'
import ClientReportTable from '../ClientReportTable'
import CityStateReportTable from '../CityStateReportTable'
import AgingReportTable from '../AgingReportTable'
import AdvanceAgingReportTable from '../AdvanceAgingReportTable'
import FeeForcastingReportTable from '../FeeForcastingReportTable'

// Every report table must keep its column headers pinned while scrolling down:
// the thead is `sticky top-0` and the table scrolls inside its own height-capped box.
const TABLES: [string, ReactElement][] = [
  ['BookingReportTable', <BookingReportTable key="b" usRows={[]} intlRows={[]} loading={false} />],
  ['BrandReportTable', <BrandReportTable key="br" brands={[]} loading={false} />],
  ['ClientReportTable', <ClientReportTable key="c" groups={[]} loading={false} />],
  ['CityStateReportTable', <CityStateReportTable key="cs" cityGroups={[]} rows={[]} loading={false} reportType="city" />],
  ['AgingReportTable', <AgingReportTable key="a" groups={[]} loading={false} />],
  ['AdvanceAgingReportTable', <AdvanceAgingReportTable key="aa" groups={[]} loading={false} />],
  ['FeeForcastingReportTable', <FeeForcastingReportTable key="f" associates={[]} grandTotal={0} loading={false} />],
]

describe.each(TABLES)('%s', (_name, element) => {
  test('has a sticky, opaque header inside a vertically scrollable box', () => {
    const { container } = render(element)

    const thead = container.querySelector('thead')!
    expect(thead).toHaveClass('sticky', 'top-0', 'bg-slate-50')

    const box = thead.closest('table')!.parentElement!
    expect(box).toHaveClass('overflow-auto')
    expect(box.className).toMatch(/max-h-/)
  })
})
