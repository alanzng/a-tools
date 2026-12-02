import { useDeferredValue, useMemo, useState } from 'react'
import { ErrorNote, OptionToggle, Panels, TextInput, ToolPage, useToolOption, type ToolError } from '@/kit'
import { DiffView } from './DiffView'
import tool from './index'
import { diffTexts, normalizeJson } from './logic'

const asBool = (v: unknown) => v === true

function prepare(text: string, normalize: boolean, side: 'Original' | 'Changed') {
  if (!normalize) return { text, error: null }
  const r = normalizeJson(text)
  if (r.ok) return { text: r.value, error: null }
  const error: ToolError = { ...r.error, message: `${side}: ${r.error.message}` }
  return { text: '', error }
}

export default function Tool() {
  const [original, setOriginal] = useState('')
  const [changed, setChanged] = useState('')
  const [storedNormalize, setNormalize] = useToolOption<boolean>(tool.slug, 'normalizeJson', false)
  const [storedIgnore, setIgnore] = useToolOption<boolean>(tool.slug, 'ignoreWhitespace', false)
  // A stale or hand-edited stored value falls back to off.
  const normalize = asBool(storedNormalize)
  const ignoreWhitespace = asBool(storedIgnore)
  // Diffing long texts on every keystroke would make typing lag; React diffs the latest input
  // when it has time and keeps the fields responsive.
  const a = useDeferredValue(original)
  const b = useDeferredValue(changed)

  const view = useMemo(() => {
    if (a === '' || b === '') return null
    const left = prepare(a, normalize, 'Original')
    const right = prepare(b, normalize, 'Changed')
    if (left.error || right.error) return { left: left.error, right: right.error, result: null, error: null }
    const diff = diffTexts(left.text, right.text, { ignoreWhitespace })
    return diff.ok
      ? { left: null, right: null, result: diff.value, error: null }
      : { left: null, right: null, result: null, error: diff.error }
  }, [a, b, normalize, ignoreWhitespace])

  const result = view?.result ?? null
  const identical = result !== null && result.newline === null && result.rows.every((r) => r.kind === 'same')

  return (
    <ToolPage tool={tool}>
      <Panels>
        <TextInput label="Original" value={original} onChange={setOriginal} autoFocus error={view?.left ?? null} />
        <TextInput label="Changed" value={changed} onChange={setChanged} error={view?.right ?? null} />
      </Panels>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <OptionToggle label="Normalize JSON" checked={normalize} onChange={setNormalize} />
        <OptionToggle label="Ignore whitespace" checked={ignoreWhitespace} onChange={setIgnore} />
        {result ? (
          <div className="ml-auto flex flex-wrap items-center gap-x-3 text-xs">
            {result.newline ? (
              <span className="text-muted-foreground">
                {`Only ${result.newline === 'original-only' ? 'Original' : 'Changed'} ends with a newline`}
              </span>
            ) : null}
            <span aria-label={`${result.added} added, ${result.removed} removed`} className="tabular-nums">
              <span className="text-success">{`+${result.added}`}</span>{' '}
              <span className="text-destructive">{`−${result.removed}`}</span>
            </span>
          </div>
        ) : null}
      </div>
      {view?.error ? <ErrorNote error={view.error} /> : null}
      {result === null ? null : identical ? (
        <p role="status" className="text-muted-foreground">
          No differences
        </p>
      ) : (
        <DiffView result={result} />
      )}
    </ToolPage>
  )
}
