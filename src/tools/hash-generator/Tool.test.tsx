import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import Tool from './Tool'
import { hashText, shaAvailable, type Algorithm } from './logic'

vi.mock('./logic', () => ({
  ALGORITHMS: ['MD5', 'SHA-1', 'SHA-256', 'SHA-512'],
  hashText: vi.fn(),
  shaAvailable: vi.fn(() => true),
}))

type Hashes = Record<Algorithm, string>

function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

function all(v: string): Hashes {
  return { 'MD5': v, 'SHA-1': v, 'SHA-256': v, 'SHA-512': v }
}

beforeEach(() => {
  vi.mocked(hashText).mockReset()
  vi.mocked(shaAvailable).mockReturnValue(true)
})

it('shows all four hashes for the typed text', async () => {
  const user = userEvent.setup()
  vi.mocked(hashText).mockResolvedValue({
    'MD5': 'm',
    'SHA-1': 's1',
    'SHA-256': 's256',
    'SHA-512': 's512',
  })
  render(<Tool />)
  await user.type(screen.getByLabelText('Text'), 'abc')
  await waitFor(() => expect(screen.getByLabelText('SHA-256')).toHaveValue('s256'))
  expect(screen.getByLabelText('MD5')).toHaveValue('m')
  expect(screen.getByLabelText('SHA-1')).toHaveValue('s1')
  expect(screen.getByLabelText('SHA-512')).toHaveValue('s512')
})

it('ignores a slow result for an older input', async () => {
  const user = userEvent.setup()
  const first = deferred<Hashes>()
  const second = deferred<Hashes>()
  vi.mocked(hashText).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  render(<Tool />)
  await user.type(screen.getByLabelText('Text'), 'ab')
  await act(async () => second.resolve(all('new')))
  await act(async () => first.resolve(all('old')))
  expect(screen.getByLabelText('MD5')).toHaveValue('new')
})

it('clears the hashes when the text is cleared', async () => {
  const user = userEvent.setup()
  vi.mocked(hashText).mockResolvedValue(all('x'))
  render(<Tool />)
  await user.type(screen.getByLabelText('Text'), 'a')
  await waitFor(() => expect(screen.getByLabelText('MD5')).toHaveValue('x'))
  await user.clear(screen.getByLabelText('Text'))
  expect(screen.getByLabelText('MD5')).toHaveValue('')
  expect(hashText).toHaveBeenCalledTimes(1)
})

it('does not apply a pending result after the text was cleared', async () => {
  const user = userEvent.setup()
  const pending = deferred<Hashes>()
  vi.mocked(hashText).mockReturnValueOnce(pending.promise)
  render(<Tool />)
  await user.type(screen.getByLabelText('Text'), 'a')
  await user.clear(screen.getByLabelText('Text'))
  await act(async () => pending.resolve(all('late')))
  expect(screen.getByLabelText('MD5')).toHaveValue('')
})

it('explains that SHA needs a secure page, and still shows MD5', async () => {
  const user = userEvent.setup()
  vi.mocked(shaAvailable).mockReturnValue(false)
  vi.mocked(hashText).mockResolvedValue({ ...all(''), 'MD5': 'm' })
  render(<Tool />)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await user.type(screen.getByLabelText('Text'), 'abc')
  expect(screen.getByRole('alert')).toHaveTextContent('SHA hashes need a secure (HTTPS) page')
  await waitFor(() => expect(screen.getByLabelText('MD5')).toHaveValue('m'))
})
