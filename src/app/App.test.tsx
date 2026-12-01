import { render, screen } from '@testing-library/react'
import { it, expect } from 'vitest'

it('test environment works', () => {
  render(<h1>a-tools</h1>)
  expect(screen.getByRole('heading', { name: 'a-tools' })).toBeInTheDocument()
  expect(typeof crypto.subtle.digest).toBe('function')
  expect(window.matchMedia('(prefers-color-scheme: dark)').matches).toBe(false)
})
