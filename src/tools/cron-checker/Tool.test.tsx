import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Tool from './Tool'

describe('Cron checker', () => {
  it('describes an expression and lists the next five runs', async () => {
    const user = userEvent.setup()
    render(<Tool />)
    await user.type(screen.getByLabelText('Cron expression'), '0 3 * * 1-5')
    expect(screen.getByLabelText('Description')).toHaveValue('At 03:00, Monday through Friday')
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

  it('focuses the input on render', () => {
    render(<Tool />)
    expect(screen.getByLabelText('Cron expression')).toHaveFocus()
  })
})
