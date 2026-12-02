import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Tool from './Tool'
import { BOTS } from './bots'
import { GOOGLE } from './fixtures'

let resolveFetch: (r: Response) => void
let rejectFetch: (e: unknown) => void
const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockImplementation(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((res, rej) => {
        resolveFetch = res
        rejectFetch = rej
        init?.signal?.addEventListener('abort', () => rej(new DOMException('', 'AbortError')))
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

const respond = async () => {
  await act(async () => {
    resolveFetch(new Response(JSON.stringify(GOOGLE), { status: 200 }))
  })
}
const input = () => screen.getByLabelText('IP address')
const lookupBtn = () => screen.getByRole('button', { name: 'Look up' })
const myIpBtn = () => screen.getByRole('button', { name: 'My IP' })

it('shows offline facts as you type, without fetching', async () => {
  render(<Tool />)
  await userEvent.type(input(), '8.8.8.8')
  expect(screen.getByText('IPv4 · public · 8.8.8.8')).toBeInTheDocument()
  expect(input()).toHaveFocus()
  expect(fetchMock).not.toHaveBeenCalled()
})

it('shows a human label for the address kind', async () => {
  render(<Tool />)
  await userEvent.type(input(), '100.64.0.1')
  expect(screen.getByText('IPv4 · carrier-grade NAT · 100.64.0.1')).toBeInTheDocument()
})

it('flags a response for a different address', async () => {
  render(<Tool />)
  await userEvent.type(input(), '8.8.8.8')
  await userEvent.click(lookupBtn())
  await act(async () => {
    resolveFetch(new Response(JSON.stringify({ ...GOOGLE, ip: '1.1.1.1' }), { status: 200 }))
  })
  expect(await screen.findByRole('alert')).toHaveTextContent('Unexpected response from ipwho.is')
  expect(screen.queryByText(/San Jose/)).toBeNull()
})

it('empty input shows nothing', () => {
  render(<Tool />)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(lookupBtn()).toBeDisabled()
})

it('invalid input shows an inline error', async () => {
  render(<Tool />)
  await userEvent.type(input(), '1.2.3')
  expect(screen.getByRole('alert')).toHaveTextContent(/not a valid IPv4 or IPv6 address/)
})

it('private address cannot be looked up', async () => {
  render(<Tool />)
  await userEvent.type(input(), '192.168.1.1')
  expect(lookupBtn()).toBeDisabled()
  expect(screen.getByText(/no public location data/)).toBeInTheDocument()
  expect(screen.queryByText('Open in ip-api')).toBeNull()
})

it('looks up on click', async () => {
  render(<Tool />)
  await userEvent.type(input(), '8.8.8.8')
  await userEvent.click(lookupBtn())
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock.mock.calls[0]?.[0]).toBe('https://ipwho.is/8.8.8.8')
  await respond()
  expect(await screen.findByText(/San Jose, California, United States 🇺🇸/)).toBeInTheDocument()
  expect(screen.getByText(/AS15169/)).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Raw JSON' }).textContent).toContain('"asn": 15169')
  expect(screen.getByRole('textbox', { name: 'Raw JSON' }).querySelector('.text-primary')).not.toBeNull()
})

it('looks up when Enter is pressed in the field', async () => {
  render(<Tool />)
  await userEvent.type(input(), '8.8.8.8{Enter}')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock.mock.calls[0]?.[0]).toBe('https://ipwho.is/8.8.8.8')
})

it('Enter on a private address does nothing', async () => {
  render(<Tool />)
  await userEvent.type(input(), '10.0.0.1{Enter}')
  expect(fetchMock).not.toHaveBeenCalled()
})

it('buttons are disabled while loading', async () => {
  render(<Tool />)
  await userEvent.type(input(), '8.8.8.8')
  await userEvent.click(lookupBtn())
  expect(lookupBtn()).toBeDisabled()
  expect(myIpBtn()).toBeDisabled()
  await userEvent.click(lookupBtn())
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('editing during a lookup discards it', async () => {
  render(<Tool />)
  await userEvent.type(input(), '8.8.8.8')
  await userEvent.click(lookupBtn())
  const signal = fetchMock.mock.calls[0]?.[1]?.signal as AbortSignal
  await userEvent.type(input(), '8')
  expect(signal.aborted).toBe(true)
  await act(async () => {
    resolveFetch(new Response(JSON.stringify(GOOGLE), { status: 200 }))
  })
  expect(screen.queryByText(/San Jose/)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(lookupBtn()).toBeEnabled()
})

it('typing during My IP keeps the typed input', async () => {
  render(<Tool />)
  await userEvent.click(myIpBtn())
  await userEvent.type(input(), '1.1.1.1')
  await respond()
  expect((input() as HTMLTextAreaElement).value).toBe('1.1.1.1')
  expect(screen.queryByText(/San Jose/)).toBeNull()
})

it('shows a status while looking up', async () => {
  render(<Tool />)
  await userEvent.type(input(), '8.8.8.8')
  await userEvent.click(lookupBtn())
  expect(screen.getByRole('status')).toHaveTextContent('Looking up…')
})

it('editing after a result hides it', async () => {
  render(<Tool />)
  await userEvent.type(input(), '8.8.8.8')
  await userEvent.click(lookupBtn())
  await respond()
  expect((await screen.findAllByText(/San Jose/)).length).toBeGreaterThan(0)
  await userEvent.clear(input())
  await userEvent.type(input(), '1.1.1.1')
  expect(screen.queryByText(/San Jose/)).toBeNull()
})

it('my IP fills the input', async () => {
  render(<Tool />)
  await userEvent.click(myIpBtn())
  expect(fetchMock.mock.calls[0]?.[0]).toBe('https://ipwho.is/')
  await respond()
  await waitFor(() => expect((input() as HTMLTextAreaElement).value).toBe('8.8.8.8'))
  expect((await screen.findAllByText(/San Jose/)).length).toBeGreaterThan(0)
})

it('offline lookup shows an error', async () => {
  render(<Tool />)
  await userEvent.type(input(), '8.8.8.8')
  await userEvent.click(lookupBtn())
  await act(async () => {
    rejectFetch(new TypeError('Failed to fetch'))
  })
  expect(await screen.findByRole('alert')).toHaveTextContent('Lookup needs a network connection')
})

it('links', async () => {
  render(<Tool />)
  await userEvent.type(input(), '8.8.8.8')
  const ipApi = screen.getByRole('link', { name: /^Open in ip-api, ?opens in a new tab$/ })
  expect(ipApi).toHaveAttribute('href', 'http://ip-api.com/json/8.8.8.8?fields=66846719')
  expect(ipApi).toHaveAttribute('target', '_blank')
  expect(screen.getByRole('link', { name: /^DNS check, ?opens in a new tab$/ })).toHaveAttribute(
    'href',
    'http://edns.ip-api.com/json',
  )
})

const FIRST = BOTS.lists[0]!
const VERIFIED = `Verified crawler: ${FIRST.bot} (${FIRST.operator})`
const NOT_LISTED = /^Not in known crawler lists/

it('highlights a verified crawler', async () => {
  render(<Tool />)
  const cidr = BOTS.lists[0]!.v4[0]!
  await userEvent.type(input(), cidr.split('/')[0]!)
  const badge = screen.getByText(VERIFIED)
  expect(badge).toHaveAttribute('title', expect.stringMatching(/^List updated \d{4}-\d{2}-\d{2}$/))
  expect(fetchMock).not.toHaveBeenCalled()
})

it('highlights a verified crawler given as an IPv4-mapped address', async () => {
  render(<Tool />)
  await userEvent.type(input(), `::ffff:${FIRST.v4[0]!.split('/')[0]!}`)
  expect(screen.getByText(VERIFIED)).toBeInTheDocument()
})

it('says not in lists for an ordinary public address', async () => {
  render(<Tool />)
  await userEvent.type(input(), '1.1.1.1')
  expect(
    screen.getByText(`Not in known crawler lists (updated ${BOTS.updated})`),
  ).toBeInTheDocument()
})

it('no crawler line for private or invalid input', async () => {
  render(<Tool />)
  expect(screen.queryByText(VERIFIED)).not.toBeInTheDocument()
  expect(screen.queryByText(NOT_LISTED)).not.toBeInTheDocument()
  await userEvent.type(input(), '192.168.1.1')
  expect(screen.queryByText(VERIFIED)).not.toBeInTheDocument()
  expect(screen.queryByText(NOT_LISTED)).not.toBeInTheDocument()
  await userEvent.clear(input())
  await userEvent.type(input(), '1.2.3')
  expect(screen.queryByText(VERIFIED)).not.toBeInTheDocument()
  expect(screen.queryByText(NOT_LISTED)).not.toBeInTheDocument()
})
