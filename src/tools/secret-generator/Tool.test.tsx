import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import Tool from './Tool'

const out = () => (screen.getByLabelText('Secrets') as HTMLTextAreaElement).value

it('generates on open, regenerates, and reacts to options', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  const first = out()
  expect(first).toHaveLength(32)
  expect(screen.getByRole('button', { name: 'Regenerate' })).toHaveFocus()
  await user.click(screen.getByRole('button', { name: 'Regenerate' }))
  expect(out()).not.toBe(first)
  await user.click(screen.getByRole('switch', { name: 'Symbols' }))
  expect(out()).toMatch(/^[A-Za-z0-9]+$/)
  await user.clear(screen.getByLabelText('Length'))
  await user.type(screen.getByLabelText('Length'), '64')
  expect(out()).toHaveLength(64)
  await user.clear(screen.getByLabelText('Count'))
  await user.type(screen.getByLabelText('Count'), '3')
  expect(out().split('\n')).toHaveLength(3)
  expect(screen.getByText(/\d+ bits · (weak|fair|strong|very strong)/)).toBeVisible()
})

it('shows an error and empty output when every type is off', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  for (const name of ['A-Z', 'a-z', '0-9', 'Symbols']) {
    await user.click(screen.getByRole('switch', { name }))
  }
  expect(screen.getByRole('alert')).toHaveTextContent('Select at least one character type.')
  expect(out()).toBe('')
  expect(screen.queryByText(/bits ·/)).toBeNull()
})

it('falls back to defaults when saved options are corrupt', () => {
  localStorage.setItem('a-tools:tool:secret-generator:length', JSON.stringify('abc'))
  localStorage.setItem('a-tools:tool:secret-generator:upper', JSON.stringify(5))
  render(<Tool />)
  expect(out()).toHaveLength(32)
  expect(screen.getByRole('switch', { name: 'A-Z' })).toBeChecked()
})
