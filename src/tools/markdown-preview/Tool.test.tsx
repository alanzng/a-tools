import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Tool from './Tool'

const preview = () => screen.getByRole('region', { name: 'Preview' })

async function setup(md?: string) {
  const user = userEvent.setup()
  render(<Tool />)
  if (md !== undefined) {
    await user.click(screen.getByLabelText('Markdown'))
    await user.paste(md)
  }
  return user
}

it('renders headings and GFM tables', async () => {
  await setup('# Title\n\n| a | b |\n|---|---|\n| 1 | 2 |')
  expect(within(preview()).getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
  expect(preview().querySelector('table')).not.toBeNull()
})

it('focuses the input and gives an empty preview for empty input', async () => {
  await setup()
  expect(screen.getByLabelText('Markdown')).toHaveFocus()
  expect(preview().textContent).toBe('')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

describe('never creates an img for non-inline images', () => {
  it.each([
    '![chart](https://x.io/c.png)',
    '![a][r]\n\n[r]: https://x.io/r.png',
    '[![badge](https://x.io/b.svg)](https://x.io)',
    '<img src="https://x.io/raw.png">',
  ])('%s', async (md) => {
    await setup(md)
    expect(preview().querySelector('img')).toBeNull()
  })

  it('shows alt text and URL in the placeholder', async () => {
    await setup('![chart](https://x.io/c.png)')
    expect(preview().textContent).toContain('chart')
    expect(preview().textContent).toContain('https://x.io/c.png')
  })
})

it('renders data:image png inline', async () => {
  await setup('![dot](data:image/png;base64,iVBORw0KGgo=)')
  const imgs = preview().querySelectorAll('img')
  expect(imgs).toHaveLength(1)
  expect(imgs[0]?.getAttribute('src')).toBe('data:image/png;base64,iVBORw0KGgo=')
  expect(imgs[0]?.getAttribute('alt')).toBe('dot')
})

it('does not render raw HTML elements', async () => {
  await setup('<script>alert(1)</script>\n\n<b>x</b>')
  expect(preview().querySelector('script')).toBeNull()
  expect(preview().querySelector('b')).toBeNull()
})

it('opens links in a new tab and drops javascript: hrefs', async () => {
  await setup('[ok](https://x.io) [bad](javascript:alert(1))')
  const ok = within(preview()).getByRole('link', { name: 'ok' })
  expect(ok).toHaveAttribute('target', '_blank')
  expect(ok).toHaveAttribute('rel', 'noopener noreferrer')
  for (const el of preview().querySelectorAll('[href]')) {
    expect(el.getAttribute('href')?.toLowerCase().startsWith('javascript:')).toBe(false)
  }
})

it('copies a code block exactly', async () => {
  const user = await setup('```ts\nconst a = 1\n```')
  expect(within(preview()).getByText('ts')).toBeInTheDocument()
  await user.click(within(preview()).getByRole('button', { name: /copy/i }))
  expect(await navigator.clipboard.readText()).toBe('const a = 1')
})

it('renders an unclosed fence as code', async () => {
  await setup('text\n\n```py\nprint(1)')
  expect(preview().querySelector('pre')?.textContent).toContain('print(1)')
})

it('wraps long tokens inside the pane', async () => {
  await setup()
  expect(preview().querySelector('.\\[overflow-wrap\\:anywhere\\]')).not.toBeNull()
})

it('copies the rendered HTML and keeps it in step with the input', async () => {
  const user = await setup()
  // The same button relabels itself "Copied" for a moment after a click, so keep the element.
  const button = screen.getByRole('button', { name: 'Copy HTML' })
  const copyHtml = () => button
  expect(copyHtml()).toBeDisabled()
  const input = screen.getByLabelText('Markdown')
  await user.click(input)
  await user.paste('# Hi')
  await user.click(copyHtml())
  expect(await navigator.clipboard.readText()).toBe('<h1>Hi</h1>')
  await user.clear(input)
  await user.paste('**b**')
  await user.click(copyHtml())
  expect(await navigator.clipboard.readText()).toBe('<p><strong>b</strong></p>')
})

it('leaves code-block chrome out of the copied HTML', async () => {
  const user = await setup('```ts\nx\n```')
  await user.click(screen.getByRole('button', { name: 'Copy HTML' }))
  const html = await navigator.clipboard.readText()
  expect(html).toContain('<code class="language-ts">x</code>')
  expect(html).not.toContain('button')
  expect(html).not.toContain('data-preview-chrome')
})

it('keeps footnote links in the page', async () => {
  await setup('Claim.[^1]\n\n[^1]: Source.')
  const anchors = [...preview().querySelectorAll('a[href^="#"]')]
  expect(anchors.length).toBeGreaterThan(0)
  for (const a of anchors) expect(a).not.toHaveAttribute('target')
})
