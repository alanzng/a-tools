import { err, ok, type Result } from '@/kit'

export function encodeUrl(text: string): Result<string> {
  try {
    return ok(encodeURIComponent(text))
  } catch {
    return err('Cannot encode: the text contains an unpaired surrogate character.')
  }
}

export function decodeUrl(text: string): Result<string> {
  const bad = /%(?![0-9A-Fa-f]{2})/.exec(text)
  if (bad) {
    const before = text.slice(0, bad.index).split('\n')
    return err('Invalid percent escape: "%" must be followed by two hex digits.', {
      line: before.length,
      column: (before.at(-1) ?? '').length + 1,
    })
  }
  try {
    return ok(decodeURIComponent(text))
  } catch {
    return err('Percent escapes do not form valid UTF-8 text.')
  }
}
