import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import Tool from './Tool'

it('renders the tool heading', () => {
  render(<Tool />)
  expect(screen.getByRole('heading', { name: 'Text Diff' })).toBeInTheDocument()
})
