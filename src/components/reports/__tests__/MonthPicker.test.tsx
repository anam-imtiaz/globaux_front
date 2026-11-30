import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MonthPicker from '../MonthPicker'

// Buttons inside the open popover, by their short month label.
function monthButton(label: string) {
  return screen.getByRole('button', { name: label })
}

async function nextYear() {
  // Year nav: [prev, next] are the only icon-only buttons in the popover header.
  const [, next] = screen.getAllByRole('button').filter(b => b.textContent === '')
  await userEvent.click(next)
}

describe('MonthPicker', () => {
  beforeEach(() => {
    jest.useFakeTimers({ advanceTimers: true }).setSystemTime(new Date('2026-09-25T12:00:00'))
  })
  afterEach(() => jest.useRealTimers())

  test('future months in the current year are enabled when no maxDate is given', async () => {
    render(<MonthPicker mode="start" value="" onChange={jest.fn()} testId="mp" />)
    await userEvent.click(screen.getByTestId('mp'))

    for (const m of ['Jan', 'Sep', 'Oct', 'Nov', 'Dec']) {
      expect(monthButton(m)).not.toBeDisabled()
    }
  })

  test('months in future years are enabled and selectable', async () => {
    const onChange = jest.fn()
    render(<MonthPicker mode="start" value="" onChange={onChange} testId="mp" />)
    await userEvent.click(screen.getByTestId('mp'))
    await nextYear()

    expect(screen.getByText('2027')).toBeInTheDocument()
    expect(monthButton('Dec')).not.toBeDisabled()
    await userEvent.click(monthButton('Mar'))
    expect(onChange).toHaveBeenCalledWith('2027-03-01')
  })

  test("'end' mode resolves a future month to its last day without capping at today", async () => {
    const onChange = jest.fn()
    render(<MonthPicker mode="end" value="" onChange={onChange} testId="mp" />)
    await userEvent.click(screen.getByTestId('mp'))
    await userEvent.click(monthButton('Oct'))
    expect(onChange).toHaveBeenCalledWith('2026-10-31')
  })

  test('an explicit maxDate still disables later months and caps the end date', async () => {
    const onChange = jest.fn()
    render(<MonthPicker mode="end" value="" maxDate="2026-10-15" onChange={onChange} testId="mp" />)
    await userEvent.click(screen.getByTestId('mp'))

    expect(monthButton('Nov')).toBeDisabled()
    await userEvent.click(monthButton('Oct'))
    expect(onChange).toHaveBeenCalledWith('2026-10-15')
  })

  test('minDate disables earlier months', async () => {
    render(<MonthPicker mode="end" value="" minDate="2026-09-01" onChange={jest.fn()} testId="mp" />)
    await userEvent.click(screen.getByTestId('mp'))

    expect(monthButton('Aug')).toBeDisabled()
    expect(monthButton('Sep')).not.toBeDisabled()
  })

  test('"This month" picks the current month even while viewing another year', async () => {
    const onChange = jest.fn()
    render(<MonthPicker mode="start" value="" onChange={onChange} testId="mp" />)
    await userEvent.click(screen.getByTestId('mp'))
    await nextYear()

    await userEvent.click(screen.getByTestId('mp-current'))
    expect(onChange).toHaveBeenCalledWith('2026-09-01')
  })
})
