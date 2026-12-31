import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { ok, type Result } from '@/kit'
import Tool from './Tool'
import { convertLines, cryptoAvailable } from './logic'

vi.mock('./logic', async (original) => {
  const real = await original<typeof import('./logic')>()
  return { ...real, convertLines: vi.fn(real.convertLines), cryptoAvailable: vi.fn(real.cryptoAvailable) }
})

const UUID = '00112233-4455-6677-8899-aabbccddeeff'
const TOKEN = 'f843a3f063fa118cb8d431858aafbb79'
const SECRET = 'example-secret'

const secret = () => screen.getByLabelText('Secret')
const uuids = () => screen.getByLabelText('UUIDs, one per line')
const encrypted = () => screen.getByLabelText('Encrypted IDs')
const swap = () => screen.getByRole('button', { name: 'Swap' })

async function fill(ids: string, key = SECRET) {
  const user = userEvent.setup()
  render(<Tool />)
  if (key) {
    await user.click(secret())
    await user.paste(key)
  }
  await user.click(uuids())
  await user.paste(ids)
  return user
}

afterEach(() => vi.clearAllMocks())

it('encrypts as you type and starts in the IDs field', async () => {
  render(<Tool />)
  expect(uuids()).toHaveFocus()
  const user = userEvent.setup()
  await user.type(uuids(), UUID)
  await user.type(secret(), SECRET)
  await waitFor(() => expect(encrypted()).toHaveValue(TOKEN))
})

it('asks for the secret instead of using an empty one', async () => {
  await fill(UUID, '')
  expect(screen.getByText('Enter the secret to see results.')).toBeInTheDocument()
  expect(encrypted()).toHaveValue('')
  expect(convertLines).not.toHaveBeenCalled()
})

it('leaves a blank row for a bad line, reports it and blocks Swap', async () => {
  await fill(`${UUID}\nnope\n${UUID}\nbad`)
  await waitFor(() => expect(encrypted()).toHaveValue(`${TOKEN}\n\n${TOKEN}\n`))
  expect(screen.getByRole('alert')).toHaveTextContent('Line 2, column 1: Not a valid UUID (1 more bad line)')
  expect(swap()).toBeDisabled()
})

it('keeps the output empty when every line is bad', async () => {
  await fill('nope\nbad')
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(encrypted()).toHaveValue('')
})

it('swaps the result into the input and flips the mode', async () => {
  const user = await fill(UUID)
  await waitFor(() => expect(swap()).toBeEnabled())
  expect(screen.queryByText(/wrong secret/i)).not.toBeInTheDocument()
  await user.click(swap())
  expect(screen.getByRole('radio', { name: 'Decrypt' })).toBeChecked()
  expect(screen.getByLabelText('Encrypted IDs, one per line')).toHaveValue(TOKEN)
  await waitFor(() => expect(screen.getByLabelText('UUIDs')).toHaveValue(UUID))
  expect(screen.getByText(/wrong secret/i)).toBeInTheDocument()
})

it('masks the secret until Show is pressed', async () => {
  const user = await fill('')
  expect(secret()).toHaveAttribute('type', 'password')
  expect(secret()).toHaveAttribute('autocomplete', 'off')
  await user.click(screen.getByRole('button', { name: 'Show secret' }))
  expect(secret()).toHaveAttribute('type', 'text')
  await user.click(screen.getByRole('button', { name: 'Hide secret' }))
  expect(secret()).toHaveAttribute('type', 'password')
})

it('stores the mode but never the secret or IDs', async () => {
  const user = await fill(UUID)
  await waitFor(() => expect(swap()).toBeEnabled())
  await user.click(swap())
  const stored = JSON.stringify({ ...localStorage })
  expect(stored).toContain('decrypt')
  for (const text of [SECRET, UUID, TOKEN]) expect(stored).not.toContain(text)
})

it('hides old results at once and ignores ones that arrive late', async () => {
  const user = await fill(UUID)
  await waitFor(() => expect(encrypted()).toHaveValue(TOKEN))
  const resolvers: Array<(r: Array<Result<string>>) => void> = []
  const slow = () => new Promise<Array<Result<string>>>((resolve) => resolvers.push(resolve))
  vi.mocked(convertLines).mockImplementationOnce(slow).mockImplementationOnce(slow)
  await user.type(secret(), 'ab')
  expect(encrypted()).toHaveValue('')
  await act(async () => resolvers[1]?.([ok('new')]))
  await act(async () => resolvers[0]?.([ok('old')]))
  expect(encrypted()).toHaveValue('new')
})

it('falls back to Encrypt when the stored mode is invalid', () => {
  localStorage.setItem('a-tools:tool:id-pseudonym:mode', '"nonsense"')
  render(<Tool />)
  expect(screen.getByRole('radio', { name: 'Encrypt' })).toBeChecked()
})

it('explains when the page is not secure', () => {
  vi.mocked(cryptoAvailable).mockReturnValueOnce(false)
  render(<Tool />)
  expect(screen.getByRole('alert')).toHaveTextContent('This tool needs a secure (HTTPS) page')
})
