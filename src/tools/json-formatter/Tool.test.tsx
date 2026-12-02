import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import Tool from './Tool'

it('formats as you type and reports errors with a position', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('JSON'))
  await user.paste('{"a":1}')
  const formatted = screen.getByRole('region', { name: 'Formatted' })
  expect(formatted.textContent).toBe('{\n  "a": 1\n}')
  expect(formatted.querySelector('.text-primary')?.textContent).toBe('"a"')
  await user.click(screen.getByRole('radio', { name: 'Minify' }))
  expect(screen.getByLabelText('Formatted')).toHaveValue('{"a":1}')
  await user.clear(screen.getByLabelText('JSON'))
  await user.paste('{"a": }')
  expect(screen.getByRole('alert')).toHaveTextContent(/Line 1, column 7/)
  expect(screen.getByLabelText('Formatted')).toHaveValue('')
})

it('unescapes stringified JSON and says so', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('JSON'))
  await user.paste('{\\"hello\\":[\\"world\\"]}')
  expect(screen.getByRole('region', { name: 'Formatted' }).textContent).toBe(
    '{\n  "hello": [\n    "world"\n  ]\n}',
  )
  expect(screen.getByText('Unescaped from a JSON string')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
  await user.click(screen.getByRole('radio', { name: 'Minify' }))
  expect(screen.getByLabelText('Formatted')).toHaveValue('{"hello":["world"]}')
  expect(screen.getByText('Unescaped from a JSON string')).toBeInTheDocument()
  await user.clear(screen.getByLabelText('JSON'))
  await user.paste('{"a":1}')
  expect(screen.queryByText('Unescaped from a JSON string')).toBeNull()
})

it('repairs and expands log JSON and says so', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('JSON'))
  await user.paste('{"payload":"{\\\\"status\\\\":\\\\"active\\\\"}"}')
  expect(screen.getByRole('region', { name: 'Formatted' }).textContent).toBe(
    '{\n  "payload": {\n    "status": "active"\n  }\n}',
  )
  expect(screen.getByText('Repaired escaping')).toBeInTheDocument()
  expect(screen.getByText('Expanded JSON inside strings')).toBeInTheDocument()
  await user.clear(screen.getByLabelText('JSON'))
  await user.paste('{"a":1}')
  expect(screen.queryByText('Repaired escaping')).toBeNull()
  expect(screen.queryByText('Expanded JSON inside strings')).toBeNull()
})
