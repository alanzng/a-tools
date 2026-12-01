import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import Tool from './Tool'

it('encodes, then decodes after switching mode', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.type(screen.getByLabelText('Input'), 'hello')
  expect(screen.getByLabelText('Output')).toHaveValue('aGVsbG8=')
  await user.click(screen.getByRole('radio', { name: 'Decode' }))
  await user.clear(screen.getByLabelText('Input'))
  await user.type(screen.getByLabelText('Input'), 'aGVsbG8')
  expect(screen.getByLabelText('Output')).toHaveValue('hello')
  expect(screen.queryByLabelText('URL-safe')).not.toBeInTheDocument()
})

it('swaps the output into the input and flips the mode', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  expect(screen.getByRole('button', { name: 'Swap' })).toBeDisabled()
  await user.type(screen.getByLabelText('Input'), 'héllo')
  await user.click(screen.getByRole('button', { name: 'Swap' }))
  expect(screen.getByRole('radio', { name: 'Decode' })).toBeChecked()
  expect(screen.getByLabelText('Input')).toHaveValue('aMOpbGxv')
  expect(screen.getByLabelText('Output')).toHaveValue('héllo')
})
