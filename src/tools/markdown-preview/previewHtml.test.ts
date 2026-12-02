import { describe, expect, it } from 'vitest'
import { previewHtml } from './previewHtml'

describe('previewHtml', () => {
  it('drops UI chrome and leaves the live DOM untouched', () => {
    const root = document.createElement('div')
    root.innerHTML =
      '<p>hi</p><div><div data-preview-chrome><span>ts</span><button>Copy</button></div><pre><code class="language-ts">x</code></pre></div>'
    expect(previewHtml(root)).toBe('<p>hi</p><div><pre><code class="language-ts">x</code></pre></div>')
    expect(root.querySelector('button')).not.toBeNull()
  })

  it('returns an empty string without a root', () => {
    expect(previewHtml(null)).toBe('')
  })
})
