import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button, OptionNumber, OptionSelect, OptionToggle, TextOutput, ToolPage, useToolOption } from '@/kit'
import tool from './index'
import { clampCount, formatUuid, generateUuids, type UuidVersion } from './logic'

const VERSIONS: Array<{ value: UuidVersion; label: string }> = [
  { value: 'v4', label: 'v4' },
  { value: 'v7', label: 'v7' },
]

export default function Tool() {
  const [storedVersion, setVersion] = useToolOption<unknown>(tool.slug, 'version', 'v4')
  const [storedCount, setCount] = useToolOption<unknown>(tool.slug, 'count', 1)
  const [storedUpper, setUpper] = useToolOption<unknown>(tool.slug, 'upper', false)
  const [storedHyphens, setHyphens] = useToolOption<unknown>(tool.slug, 'hyphens', true)
  const version: UuidVersion = storedVersion === 'v7' ? 'v7' : 'v4'
  const count = clampCount(typeof storedCount === 'number' ? storedCount : 1)
  const upper = storedUpper === true
  const hyphens = storedHyphens !== false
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

  const shown = ids.map((id) => formatUuid(id, { upper, hyphens }))

  return (
    <ToolPage tool={tool}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <OptionSelect label="Version" value={version} onChange={onVersion} options={VERSIONS} />
        <OptionNumber label="Count" value={count} onChange={onCount} min={1} max={100} />
        <OptionToggle label="Uppercase" checked={upper} onChange={setUpper} />
        <OptionToggle label="Hyphens" checked={hyphens} onChange={setHyphens} />
      </div>
      <div>
        <Button type="button" autoFocus onClick={() => setIds(generateUuids(version, count))}>
          <RefreshCw aria-hidden />
          Regenerate
        </Button>
      </div>
      <TextOutput label="UUIDs" value={shown.join('\n')} rows={Math.min(Math.max(shown.length, 3), 12)} />
    </ToolPage>
  )
}
