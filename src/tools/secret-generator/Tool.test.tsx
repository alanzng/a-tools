import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import Tool from './Tool'

it('shows the input in the output', async () => {
  render(
    <MemoryRouter>
      <Tool />
    </MemoryRouter>,
  )
  await userEvent.type(screen.getByLabelText('Input'), 'abc')
  expect(screen.getByLabelText('Output')).toHaveValue('abc')
})
