import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import Tool from './Tool'

it('diffs as you type, normalizes JSON and names the side of a JSON error', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('Original'))
  await user.paste('port: 8080\nhost: x')
  await user.click(screen.getByLabelText('Changed'))
  await user.paste('port: 9090\nhost: x')
  const diff = screen.getByRole('region', { name: 'Diff' })
  expect(within(diff).getAllByText('removed', { exact: true })).toHaveLength(1)
  expect(within(diff).getAllByText('added', { exact: true })).toHaveLength(1)
  expect(screen.getByLabelText('1 added, 1 removed')).toHaveTextContent('+1 −1')

  await user.clear(screen.getByLabelText('Original'))
  await user.paste('{"b":1,"a":2}')
  await user.clear(screen.getByLabelText('Changed'))
  await user.paste('{\n  "a": 2,\n  "b": 1\n}')
  await user.click(screen.getByRole('switch', { name: 'Normalize JSON' }))
  expect(screen.getByText('No differences')).toBeInTheDocument()

  await user.clear(screen.getByLabelText('Changed'))
  await user.paste('{"a": }')
  expect(screen.getByRole('alert')).toHaveTextContent(/Changed: /)
  expect(screen.queryByRole('region', { name: 'Diff' })).toBeNull()
})

it('shows nothing until both texts are filled', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('Original'))
  await user.paste('a')
  expect(screen.queryByRole('region', { name: 'Diff' })).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText('No differences')).toBeNull()
})

it('says which side alone ends with a newline', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('Original'))
  await user.paste('a\n')
  await user.click(screen.getByLabelText('Changed'))
  await user.paste('a')
  expect(screen.getByText('Only Original ends with a newline')).toBeInTheDocument()
  expect(screen.queryByText('No differences')).toBeNull()
})

it('says when the texts are too different to compare quickly', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('Original'))
  await user.paste(Array.from({ length: 20_000 }, (_, i) => `alpha ${i}`).join('\n'))
  await user.click(screen.getByLabelText('Changed'))
  await user.paste(Array.from({ length: 20_000 }, (_, i) => `beta ${i * 7}`).join('\n'))
  expect(await screen.findByRole('alert')).toHaveTextContent(/too different/i)
  expect(screen.queryByRole('region', { name: 'Diff' })).toBeNull()
}, 30_000)
