import { useState } from 'react'
import { OptionNumber, OptionSelect, TextOutput, ToolPage, useToolOption } from '@/kit'
import tool from './index'
import { clampCount, generateUuids, type UuidVersion } from './logic'

const VERSIONS: Array<{ value: UuidVersion; label: string }> = [
  { value: 'v4', label: 'v4' },
  { value: 'v7', label: 'v7' },
]

export default function Tool() {
  const [storedVersion, setVersion] = useToolOption<unknown>(tool.slug, 'version', 'v4')
  const [storedCount, setCount] = useToolOption<unknown>(tool.slug, 'count', 1)
  const version: UuidVersion = storedVersion === 'v7' ? 'v7' : 'v4'
  const count = clampCount(typeof storedCount === 'number' ? storedCount : 1)
  const [ids, setIds] = useState(() => generateUuids(version, count))

  function onVersion(v: UuidVersion) {
    setVersion(v)
    setIds(generateUuids(v, count))
  }

  function onCount(n: number) {
    const c = clampCount(n)
    setCount(c)
    setIds(generateUuids(version, c))
  }

  return (
    <ToolPage tool={tool}>
      <div className="flex flex-wrap items-center gap-4">
        <OptionSelect label="Version" value={version} onChange={onVersion} options={VERSIONS} />
        <OptionNumber label="Count" value={count} onChange={onCount} min={1} max={100} />
        <button
          type="button"
          autoFocus
          onClick={() => setIds(generateUuids(version, count))}
          className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Regenerate
        </button>
      </div>
      <TextOutput label="UUIDs" value={ids.join('\n')} rows={Math.min(Math.max(ids.length, 3), 12)} />
    </ToolPage>
  )
}
