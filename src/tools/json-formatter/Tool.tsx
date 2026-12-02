import { useDeferredValue, useState } from 'react'
import { JsonOutput, OptionSelect, Panels, TextInput, TextOutput, ToolPage, useToolOption } from '@/kit'
import tool from './index'
import { formatEscapedJson, type JsonStyle } from './logic'

const STYLES: Array<{ value: JsonStyle; label: string }> = [
  { value: '2', label: '2 spaces' },
  { value: '4', label: '4 spaces' },
  { value: 'tab', label: 'Tabs' },
  { value: 'minify', label: 'Minify' },
]

export default function Tool() {
  const [input, setInput] = useState('')
  const [stored, setStyle] = useToolOption<JsonStyle>(tool.slug, 'style', '2')
  // A stale or hand-edited stored value falls back to the default.
  const style = STYLES.some((s) => s.value === stored) ? stored : '2'
  // Formatting a large document on every keystroke would make typing lag; React formats the
  // latest input when it has time and keeps the field itself responsive.
  const deferred = useDeferredValue(input)
  const { result, layers } = formatEscapedJson(deferred, style)

  return (
    <ToolPage tool={tool}>
      <OptionSelect label="Style" value={style} onChange={setStyle} options={STYLES} />
      {layers > 0 && <p className="text-xs text-muted-foreground">Unescaped from a JSON string</p>}
      <Panels>
        <TextInput
          label="JSON"
          value={input}
          onChange={setInput}
          autoFocus
          error={result.ok ? null : result.error}
        />
        {style === 'minify' ? (
          <TextOutput label="Formatted" value={result.ok ? result.value : ''} />
        ) : (
          <JsonOutput label="Formatted" value={result.ok ? result.value : ''} />
        )}
      </Panels>
    </ToolPage>
  )
}
