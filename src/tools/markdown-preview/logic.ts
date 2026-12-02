export type ImageSource = { kind: 'inline'; src: string } | { kind: 'blocked'; url: string }

/**
 * Decides whether a Markdown image may be shown. Only raster `data:image/…` URLs render as real
 * images: anything else (remote, protocol-relative or relative, which would hit the app's own
 * host) would make the browser fetch it, and SVG data URLs can reference external resources.
 */
export function classifyImage(src: string | undefined): ImageSource {
  const s = (src ?? '').trim().toLowerCase()
  if (s.startsWith('data:image/') && !s.startsWith('data:image/svg+xml')) return { kind: 'inline', src: src ?? '' }
  return { kind: 'blocked', url: src ?? '' }
}
