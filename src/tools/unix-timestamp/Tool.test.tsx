import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Tool from './Tool'

describe('Unix timestamp converter', () => {
  it('converts a timestamp and says which unit it assumed', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.type(screen.getByLabelText('Timestamp'), '1796121000')
    expect(screen.getByLabelText('ISO 8601')).toHaveValue('2026-12-01T10:30:00.000Z')
    expect(screen.getByText(/^Read as seconds · /)).toBeInTheDocument()
  })

  it('fills the current time with Now', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.click(screen.getAllByRole('button', { name: 'Now' })[0]!)
    expect(Number((screen.getByLabelText('Timestamp') as HTMLTextAreaElement).value)).toBeCloseTo(Date.now() / 1000, -1)
  })

  it('converts a date to a timestamp and flags bad input inline', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.type(screen.getByLabelText('Date'), '2026-12-01T10:30:00Z')
    expect(screen.getByLabelText('Seconds')).toHaveValue('1796121000')
    await user.type(screen.getByLabelText('Date'), 'x')
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByLabelText('Seconds')).toHaveValue('')
  })

  it('shows blank outputs and no error for blank inputs', () => {
    render(<Tool />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('ISO 8601')).toHaveValue('')
    expect(screen.getByLabelText('Milliseconds')).toHaveValue('')
  })
  it('fills the date side with Now and converts it', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.click(screen.getAllByRole('button', { name: 'Now' })[1]!)
    expect(Number((screen.getByLabelText('Seconds') as HTMLTextAreaElement).value)).toBeCloseTo(Date.now() / 1000, -1)
  })

  it('says how far the timestamp is from now', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.type(screen.getByLabelText('Timestamp'), String(Math.floor(Date.now() / 1000) - 7200))
    expect(screen.getByText(/2 hours ago/)).toBeInTheDocument()
  })

  it('shows Go formats in UTC by default', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.type(screen.getByLabelText('Timestamp'), '1796121000')
    expect(screen.getByLabelText('RFC3339')).toHaveValue('2026-12-01T10:30:00Z')
    expect(screen.getByLabelText('ANSIC')).toHaveValue('Tue Dec  1 10:30:00 2026')
  })

  it('switches the Go formats to local time', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.type(screen.getByLabelText('Timestamp'), '1796121000')
    await user.click(screen.getByRole('radio', { name: 'Local' }))
    const off = -new Date(1796121000000).getTimezoneOffset()
    const value = (screen.getByLabelText('RFC3339') as HTMLTextAreaElement).value
    if (off === 0) expect(value).toBe('2026-12-01T10:30:00Z')
    else expect(value).not.toBe('2026-12-01T10:30:00Z')
  })

  it('reads a Go-format date and names the format', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.type(screen.getByLabelText('Date'), 'Tue, 01 Dec 2026 10:30:00 GMT')
    expect(screen.getByLabelText('Seconds')).toHaveValue('1796121000')
    expect(screen.getByText('Read as RFC1123')).toBeInTheDocument()
  })
})
