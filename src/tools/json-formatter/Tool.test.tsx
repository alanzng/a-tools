import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import Tool from './Tool'

it('formats as you type and reports errors with a position', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('JSON'))
  await user.paste('{"a":1}')
  expect(screen.getByLabelText('Formatted')).toHaveValue('{\n  "a": 1\n}')
  await user.click(screen.getByRole('radio', { name: 'Minify' }))
  expect(screen.getByLabelText('Formatted')).toHaveValue('{"a":1}')
  await user.clear(screen.getByLabelText('JSON'))
  await user.paste('{"a": }')
  expect(screen.getByRole('alert')).toHaveTextContent(/Line 1, column 7/)
  expect(screen.getByLabelText('Formatted')).toHaveValue('')
})
