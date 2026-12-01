import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Tool from './Tool'

describe('Cron checker', () => {
  it('describes an expression and lists the next five runs', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.type(screen.getByLabelText('Cron expression'), '0 3 * * 1-5')
    expect(screen.getByLabelText('Description')).toHaveValue('At 03:00, Monday through Friday (UTC)')
    const table = screen.getByRole('table', { name: 'Next 5 runs' })
    expect(within(table).getAllByRole('row')).toHaveLength(6)
    expect(within(table).getByRole('columnheader', { name: 'UTC' })).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: 'Local' })).toBeInTheDocument()
  })

  it('flags a bad expression inline and clears the description', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.type(screen.getByLabelText('Cron expression'), '0 25 * * *')
    expect(screen.getByRole('alert')).toHaveTextContent('hour: 25 is out of range 0–23')
    expect(screen.getByLabelText('Description')).toHaveValue('')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows no error and no table for empty input', () => {
    render(<Tool />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('remembers the zone option', async () => {
    const user = userEvent.setup()
    const first = render(<Tool />)
    expect(screen.getByRole('radio', { name: 'UTC' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Local' }))
    expect(screen.getByRole('radio', { name: 'Local' })).toBeChecked()
    first.unmount()
    render(<Tool />)
    expect(screen.getByRole('radio', { name: 'Local' })).toBeChecked()
  })

  it('names the clock the description is in', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.type(screen.getByLabelText('Cron expression'), '0 3 * * 1-5')
    await user.click(screen.getByRole('radio', { name: 'Local' }))
    expect(screen.getByLabelText('Description')).toHaveValue('At 03:00, Monday through Friday (local time)')
  })

  describe('with a ticking clock', () => {
    afterEach(() => vi.useRealTimers())

    it('drops runs that have passed when the minute changes', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-01-05T03:00:30Z'))
      render(<Tool />)
      fireEvent.change(screen.getByLabelText('Cron expression'), { target: { value: '* * * * *' } })
      const first = () => within(screen.getByRole('table', { name: 'Next 5 runs' })).getAllByRole('row')[1]
      expect(first()).toHaveTextContent('03:01')
      act(() => {
        vi.advanceTimersByTime(90_000)
      })
      expect(first()).toHaveTextContent('03:02')
    })
  })

  describe('syntax hint', () => {
    const openHint = async (user: ReturnType<typeof userEvent.setup>) => {
      const summary = screen.getByText('Syntax')
      await user.click(summary)
      const details = summary.closest('details') as HTMLDetailsElement
      if (!details.open) {
        // jsdom does not toggle <details> on summary click
        details.open = true
        fireEvent(details, new Event('toggle'))
      }
      return details
    }

    it('is closed by default', () => {
      render(<Tool />)
      expect(screen.getByText('Syntax').closest('details')).not.toHaveAttribute('open')
    })

    it('opens and remembers it', async () => {
      const user = userEvent.setup()
      const first = render(<Tool />)
      const details = await openHint(user)
      expect(details).toHaveAttribute('open')
      first.unmount()
      render(<Tool />)
      expect(screen.getByText('Syntax').closest('details')).toHaveAttribute('open')
    })

    it('fills the input from an example', async () => {
      const user = userEvent.setup()
      render(<Tool />)
      await openHint(user)
      await user.click(screen.getByRole('button', { name: 'Use 0 9 * * 1-5' }))
      expect((screen.getByLabelText('Cron expression') as HTMLTextAreaElement).value).toBe('0 9 * * 1-5')
      expect(screen.getByLabelText('Description')).toHaveValue('At 09:00, Monday through Friday (UTC)')
    })

    it('captions examples with describeCron and shows the syntax', async () => {
      const user = userEvent.setup()
      render(<Tool />)
      const details = await openHint(user)
      expect(within(details).getByText('Every 15 minutes')).toBeInTheDocument()
      expect(within(details).getByText(/0 and 7 = Sunday/)).toBeInTheDocument()
      expect(within(details).getByText('*/15')).toBeInTheDocument()
      expect(within(details).getByText(/@daily/)).toBeInTheDocument()
    })
  })

  it('focuses the input on render', () => {
    render(<Tool />)
    expect(screen.getByLabelText('Cron expression')).toHaveFocus()
  })
})
