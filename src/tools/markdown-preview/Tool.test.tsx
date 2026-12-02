import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import Tool from './Tool'

it('focuses the Markdown input', () => {
  render(<Tool />)
  expect(screen.getByLabelText('Markdown')).toHaveFocus()
})
