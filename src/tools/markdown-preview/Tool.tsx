import { useDeferredValue, useId, useLayoutEffect, useRef, useState } from 'react'
import { CopyButton, Panels, TextInput, ToolPage } from '@/kit'
import tool from './index'
import { Preview } from './Preview'
import { previewHtml } from './previewHtml'

export default function Tool() {
  const [input, setInput] = useState('')
  // Rendering a long document on every keystroke would make typing lag; React renders the
  // latest input when it has time and keeps the field itself responsive.
  const deferred = useDeferredValue(input)
  const labelId = useId()
  const previewRef = useRef<HTMLDivElement>(null)
  const [html, setHtml] = useState('')
  // The HTML is read back from the rendered preview, so it is exactly what is on screen.
  useLayoutEffect(() => setHtml(previewHtml(previewRef.current)), [deferred])

  return (
    <ToolPage tool={tool}>
      <Panels>
        <TextInput label="Markdown" value={input} onChange={setInput} autoFocus />
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
          <div className="flex min-h-7 items-center justify-between gap-2 border-b border-border bg-muted px-2 py-0.5">
            <span id={labelId} className="text-xs font-semibold text-muted-foreground">
              Preview
            </span>
            <CopyButton value={html} label="Copy HTML" />
          </div>
          <div
            role="region"
            aria-labelledby={labelId}
            tabIndex={0}
            className="max-h-[75dvh] min-h-[calc(10lh+0.75rem)] flex-1 overflow-auto px-3 py-2 outline-none"
          >
            <Preview ref={previewRef} markdown={deferred} />
          </div>
        </div>
      </Panels>
    </ToolPage>
  )
}
