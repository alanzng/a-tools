import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import Tool from './Tool'

it('generates on open, on option change and on Regenerate', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  const out = () => (screen.getByLabelText('UUIDs') as HTMLTextAreaElement).value
  const first = out()
  expect(first).toMatch(/^[0-9a-f-]{36}$/)
  expect(screen.getByRole('button', { name: 'Regenerate' })).toHaveFocus()
  await user.click(screen.getByRole('button', { name: 'Regenerate' }))
  expect(out()).not.toBe(first)
  await user.click(screen.getByRole('radio', { name: 'v7' }))
  expect(out()[14]).toBe('7')
  await user.clear(screen.getByLabelText('Count'))
  await user.type(screen.getByLabelText('Count'), '3')
  expect(out().split('\n')).toHaveLength(3)
})

it('formats as uppercase without hyphens, keeping the same ids', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  const out = () => (screen.getByLabelText('UUIDs') as HTMLTextAreaElement).value
  const first = out()
  await user.click(screen.getByRole('switch', { name: 'Uppercase' }))
  await user.click(screen.getByRole('switch', { name: 'Hyphens' }))
  expect(out()).toBe(first.replace(/-/g, '').toUpperCase())
})
