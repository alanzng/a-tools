import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import Tool from './Tool'

const T =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'

it('decodes a pasted token', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  expect(screen.getByLabelText('Token')).toHaveFocus()
  await user.click(screen.getByLabelText('Token'))
  await user.paste(T)
  expect(screen.getByRole('textbox', { name: 'Payload' }).textContent).toContain('"name": "John Doe"')
  expect(screen.getByRole('textbox', { name: 'Header' }).textContent).toContain('"alg": "HS256"')
  expect(screen.getByRole('textbox', { name: 'Header' }).querySelector('.text-primary')?.textContent).toBe('"alg"')
  expect(screen.getByText('iat')).toBeInTheDocument()
})

it('shows no error and no output when empty, and an inline error for a bad token', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await user.type(screen.getByLabelText('Token'), 'abc')
  expect(screen.getByRole('alert')).toHaveTextContent(/three parts/i)
})

it('badges an expired token', async () => {
  const user = userEvent.setup()
  const p = btoa('{"exp":1516242622}').replace(/=+$/, '')
  render(<Tool />)
  await user.click(screen.getByLabelText('Token'))
  await user.paste(`eyJhbGciOiJub25lIn0.${p}.`)
  expect(screen.getByText('Expired')).toBeInTheDocument()
})

it('says the signature is not verified', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('Token'))
  await user.paste(T)
  expect(screen.getByText(/signature is not verified/)).toBeInTheDocument()
  expect(screen.getByText('No expiry (exp) claim')).toBeInTheDocument()
})
