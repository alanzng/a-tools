import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import Tool from './Tool'

it('encodes, and shows a percent error when decoding bad input', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.type(screen.getByLabelText('Input'), 'a b')
  expect(screen.getByLabelText('Output')).toHaveValue('a%20b')
  await user.click(screen.getByRole('radio', { name: 'Decode' }))
  await user.clear(screen.getByLabelText('Input'))
  await user.type(screen.getByLabelText('Input'), '100%')
  expect(screen.getByRole('alert')).toHaveTextContent(/percent/i)
  expect(screen.getByLabelText('Output')).toHaveValue('')
})

it('swaps the output into the input and flips the mode', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.type(screen.getByLabelText('Input'), 'a b&c')
  await user.click(screen.getByRole('button', { name: 'Swap' }))
  expect(screen.getByRole('radio', { name: 'Decode' })).toBeChecked()
  expect(screen.getByLabelText('Output')).toHaveValue('a b&c')
})
