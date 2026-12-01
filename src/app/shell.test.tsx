import type { ReactNode } from 'react'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import { Star } from 'lucide-react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToolPage, type Category, type ToolDescriptor } from '@/kit'
import { buildRegistry } from '@/registry/registry'
import { renderApp } from '@/test/renderApp'

declare global {
  var __boomFixed: boolean | undefined
}

function fixture(
  slug: string,
  name: string,
  category: Category,
  keywords: string[] = [],
  Body: () => ReactNode = () => <p>{slug} body</p>,
): ToolDescriptor {
  const tool: ToolDescriptor = {
    slug,
    name,
    description: `${name} fixture tool`,
    category,
    keywords,
    icon: Star,
    component: () =>
      Promise.resolve({
        default: () => (
          <ToolPage tool={tool}>
            <Body />
          </ToolPage>
        ),
      }),
  }
  return tool
}

const alpha = fixture('alpha', 'Alpha', 'encoding', ['first'])
const beta = fixture('beta', 'Beta', 'web')
const gamma = fixture('gamma', 'Gamma', 'web')
const boom: ToolDescriptor = {
  ...fixture('boom', 'Boom', 'crypto'),
  component: () => Promise.resolve({ default: Boom }),
}

function Boom() {
  if (!globalThis.__boomFixed) throw new Error('kaboom')
  return (
    <ToolPage tool={boom}>
      <p>boom body</p>
    </ToolPage>
  )
}

const reg = buildRegistry(
  Object.fromEntries([alpha, beta, gamma, boom].map((t) => [`../tools/${t.slug}/index.ts`, { default: t }])),
)

describe('app shell', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    globalThis.__boomFixed = undefined
  })

  it('home lists every tool grouped by category', () => {
    renderApp(reg, '/')
    const main = within(screen.getByRole('main'))
    expect(main.getByRole('heading', { name: 'Encoding' })).toBeInTheDocument()
    expect(main.getByRole('link', { name: /Alpha/ })).toHaveAttribute('href', '/tools/alpha')
  })

  it('opens a tool from the sidebar and marks it current', async () => {
    const { user } = renderApp(reg, '/')
    await user.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Beta' }))
    expect(await screen.findByRole('heading', { name: 'Beta' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'Beta' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('shows not-found for an unknown slug and keeps the sidebar', async () => {
    renderApp(reg, '/tools/nope')
    expect(await screen.findByText('Tool not found')).toBeInTheDocument()
    expect(screen.getByRole('navigation')).toBeInTheDocument()
  })

  it('finds a tool by keyword in the command palette and opens it', async () => {
    const { user } = renderApp(reg, '/')
    await user.keyboard('{Control>}k{/Control}')
    await user.type(screen.getByPlaceholderText('Search tools…'), 'first')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('alpha body')).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Search tools…')).not.toBeInTheDocument()
  })

  it('lists recently used tools first when the palette opens empty, leaving out the current tool', async () => {
    const { user, router } = renderApp(reg, '/tools/alpha')
    await screen.findByText('alpha body')
    await act(() => router.navigate('/tools/beta'))
    await screen.findByRole('heading', { name: 'Beta' })
    await user.keyboard('{Meta>}k{/Meta}')
    const recent = within(screen.getByRole('group', { name: 'Recent' })).getAllByRole('option')
    expect(recent.map((o) => o.textContent)).toEqual([expect.stringContaining('Alpha')])
  })

  it('returns to the previous tool with Cmd/Ctrl+K then Enter', async () => {
    const { user, router } = renderApp(reg, '/tools/alpha')
    await screen.findByText('alpha body')
    await act(() => router.navigate('/tools/beta'))
    await screen.findByText('beta body')
    await user.keyboard('{Control>}k{/Control}')
    await waitFor(() => expect(screen.getByPlaceholderText('Search tools…')).toHaveFocus())
    await user.keyboard('{Enter}')
    expect(await screen.findByText('alpha body')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/tools/alpha')
  })

  it('pins favourites in the sidebar and keeps them after a reload', async () => {
    const first = renderApp(reg, '/tools/alpha')
    await first.user.click(await screen.findByRole('button', { name: 'Add to favourites' }))
    cleanup() // localStorage is kept
    renderApp(reg, '/')
    expect(
      within(screen.getByRole('group', { name: 'Favourites' })).getByRole('link', { name: 'Alpha' }),
    ).toBeInTheDocument()
  })

  it('stars a tool from its home card and pins it in the sidebar', async () => {
    const { user } = renderApp(reg, '/')
    expect(screen.queryByRole('group', { name: 'Favourites' })).not.toBeInTheDocument()
    const star = screen.getByRole('button', { name: 'Add Beta to favourites' })
    expect(star).toHaveAttribute('aria-pressed', 'false')
    expect(star.closest('a')).toBeNull()
    await user.click(star)
    expect(
      within(screen.getByRole('group', { name: 'Favourites' })).getByRole('link', { name: 'Beta' }),
    ).toBeInTheDocument()
    const unstars = screen.getAllByRole('button', { name: 'Remove Beta from favourites' })
    expect(unstars).toHaveLength(2) // the card in Favourites and the one in its category
    expect(unstars[0]).toHaveAttribute('aria-pressed', 'true')
    await user.click(unstars[0]!)
    expect(screen.queryByRole('group', { name: 'Favourites' })).not.toBeInTheDocument()
  })

  it('ignores favourites and recents that name tools which no longer exist', async () => {
    localStorage.setItem('a-tools:favourites', '["gone","alpha"]')
    localStorage.setItem('a-tools:recents', '["gone","beta"]')
    const { user } = renderApp(reg, '/')
    expect(within(screen.getByRole('group', { name: 'Favourites' })).getAllByRole('link')).toHaveLength(1)
    await user.keyboard('{Control>}k{/Control}')
    expect(within(screen.getByRole('group', { name: 'Recent' })).getAllByRole('option')).toHaveLength(1)
  })

  it('shows a stored favourite or recent once even if it is stored twice', async () => {
    const consoleError = vi.spyOn(console, 'error')
    localStorage.setItem('a-tools:favourites', '["alpha","alpha"]')
    localStorage.setItem('a-tools:recents', '["beta","beta"]')
    const { user } = renderApp(reg, '/')
    expect(within(screen.getByRole('group', { name: 'Favourites' })).getAllByRole('link')).toHaveLength(1)
    await user.keyboard('{Control>}k{/Control}')
    expect(within(screen.getByRole('group', { name: 'Recent' })).getAllByRole('option')).toHaveLength(1)
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('contains a crashing tool and recovers with "Reload tool"', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user } = renderApp(reg, '/tools/boom')
    expect(await screen.findByText('This tool crashed')).toBeInTheDocument()
    expect(screen.getByText('kaboom')).toBeInTheDocument()
    expect(screen.getByRole('navigation')).toBeInTheDocument()
    globalThis.__boomFixed = true
    await user.click(screen.getByRole('button', { name: 'Reload tool' }))
    expect(await screen.findByRole('heading', { name: 'Boom' })).toBeInTheDocument()
  })

  it('retries a tool whose code failed to load when "Reload tool" is pressed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const base = fixture('flaky', 'Flaky', 'web')
    let calls = 0
    const flaky: ToolDescriptor = {
      ...base,
      component: () => (++calls === 1 ? Promise.reject(new Error('chunk failed')) : base.component()),
    }
    const { user } = renderApp(buildRegistry({ '../tools/flaky/index.ts': { default: flaky } }), '/tools/flaky')
    expect(await screen.findByText('chunk failed')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reload tool' }))
    expect(await screen.findByText('flaky body')).toBeInTheDocument()
  })

  it('opens the palette from the not-found page and closes it with Escape', async () => {
    const { user } = renderApp(reg, '/tools/nope')
    await user.click(screen.getByRole('button', { name: 'Search tools' }))
    await waitFor(() => expect(screen.getByPlaceholderText('Search tools…')).toHaveFocus())
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByPlaceholderText('Search tools…')).not.toBeInTheDocument())
  })

  it('says so when a search finds nothing', async () => {
    const { user } = renderApp(reg, '/')
    await user.click(within(screen.getByRole('navigation')).getByRole('button', { name: 'Search…' }))
    await user.type(screen.getByPlaceholderText('Search tools…'), 'zzz')
    expect(screen.getByText('No tools found.')).toBeInTheDocument()
  })

  it('starts dark and cycles the theme light, dark, system', async () => {
    const { user } = renderApp(reg, '/')
    expect(document.documentElement).toHaveClass('dark')
    await user.click(screen.getByRole('button', { name: 'Theme: Dark' }))
    expect(localStorage.getItem('a-tools:theme')).toBe('"system"')
    expect(document.documentElement).not.toHaveClass('dark') // the test system prefers light
    await user.click(screen.getByRole('button', { name: 'Theme: System' }))
    expect(document.documentElement).not.toHaveClass('dark')
    await user.click(screen.getByRole('button', { name: 'Theme: Light' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem('a-tools:theme')).toBe('"dark"')
    expect(screen.getByRole('button', { name: 'Theme: Dark' })).toBeInTheDocument()
  })

  it('works with no tools at all', () => {
    renderApp(buildRegistry({}), '/')
    expect(screen.getByText('No tools yet.')).toBeInTheDocument()
    expect(within(screen.getByRole('navigation')).queryAllByRole('link')).toHaveLength(1) // the app name
  })

  it('remembers a collapsed category', async () => {
    const { user } = renderApp(reg, '/')
    await user.click(screen.getByRole('button', { name: 'Web' }))
    expect(within(screen.getByRole('navigation')).queryByRole('link', { name: 'Beta' })).not.toBeInTheDocument()
    expect(localStorage.getItem('a-tools:sidebar:collapsed')).toBe('["web"]')
  })
})
