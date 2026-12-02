/** Marks preview elements that are UI (code-block label, copy button), not rendered Markdown. */
export const CHROME_ATTR = 'data-preview-chrome'

/** The rendered preview's HTML without UI chrome. Works on a copy; the live DOM is untouched. */
export function previewHtml(root: Element | null): string {
  if (!root) return ''
  const copy = root.cloneNode(true) as Element
  for (const el of copy.querySelectorAll(`[${CHROME_ATTR}]`)) el.remove()
  return copy.innerHTML
}
