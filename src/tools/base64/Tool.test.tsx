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
