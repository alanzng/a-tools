import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import {
  Button,
  ErrorNote,
  OptionNumber,
  OptionToggle,
  TextOutput,
  ToolPage,
  useToolOption,
} from '@/kit'
import tool from './index'
import {
  clampCount,
  clampLength,
  entropyBits,
  generateSecrets,
  strengthLabel,
  type CharSet,
  type SecretOptions,
} from './logic'

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)

export default function Tool() {
  const [storedUpper, setUpper] = useToolOption<unknown>(tool.slug, 'upper', true)
  const [storedLower, setLower] = useToolOption<unknown>(tool.slug, 'lower', true)
  const [storedDigits, setDigits] = useToolOption<unknown>(tool.slug, 'digits', true)
  const [storedSymbols, setSymbols] = useToolOption<unknown>(tool.slug, 'symbols', true)
  const [storedLookAlikes, setLookAlikes] = useToolOption<unknown>(tool.slug, 'lookAlikes', false)
  const [storedLength, setLength] = useToolOption<unknown>(tool.slug, 'length', 32)
  const [storedCount, setCount] = useToolOption<unknown>(tool.slug, 'count', 1)

  const flags = {
    upper: bool(storedUpper, true),
    lower: bool(storedLower, true),
    digits: bool(storedDigits, true),
    symbols: bool(storedSymbols, true),
  }
  const lookAlikes = bool(storedLookAlikes, false)
  const length = clampLength(typeof storedLength === 'number' ? storedLength : 32)
  const count = clampCount(typeof storedCount === 'number' ? storedCount : 1)

  const build = (f: typeof flags, la: boolean, len: number): SecretOptions => ({
    sets: (['upper', 'lower', 'digits', 'symbols'] as CharSet[]).filter((s) => f[s]),
    length: len,
    excludeLookAlikes: la,
  })
  const opts = build(flags, lookAlikes, length)

  const [result, setResult] = useState(() => generateSecrets(opts, count))

  function regenerate(o: SecretOptions, c: number) {
    setResult(generateSecrets(o, c))
  }

  function onSet(key: CharSet, setter: (v: boolean) => void) {
    return (v: boolean) => {
      setter(v)
      regenerate(build({ ...flags, [key]: v }, lookAlikes, length), count)
    }
  }

  const keys = result.ok ? result.value : []
  const bits = opts.sets.length > 0 ? entropyBits(opts) : null

  return (
    <ToolPage tool={tool}>
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-xs font-semibold text-muted-foreground">Characters</legend>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <OptionToggle label="A-Z" checked={flags.upper} onChange={onSet('upper', setUpper)} />
          <OptionToggle label="a-z" checked={flags.lower} onChange={onSet('lower', setLower)} />
          <OptionToggle label="0-9" checked={flags.digits} onChange={onSet('digits', setDigits)} />
          <OptionToggle label="Symbols" checked={flags.symbols} onChange={onSet('symbols', setSymbols)} />
          <OptionToggle
            label="Exclude look-alikes"
            checked={lookAlikes}
            onChange={(v) => {
              setLookAlikes(v)
              regenerate(build(flags, v, length), count)
            }}
          />
        </div>
        {!result.ok && <ErrorNote error={result.error} />}
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <OptionNumber
          label="Length"
          value={length}
          min={8}
          max={256}
          onChange={(n) => {
            const l = clampLength(n)
            setLength(l)
            regenerate(build(flags, lookAlikes, l), count)
          }}
        />
        <OptionNumber
          label="Count"
          value={count}
          min={1}
          max={20}
          onChange={(n) => {
            const c = clampCount(n)
            setCount(c)
            regenerate(opts, c)
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" autoFocus onClick={() => regenerate(opts, count)}>
          <RefreshCw aria-hidden />
          Regenerate
        </Button>
        {bits !== null && (
          <p className="text-muted-foreground">{`${Math.floor(bits)} bits · ${strengthLabel(bits)}`}</p>
        )}
      </div>
      <TextOutput
        label="Secrets"
        value={result.ok ? keys.join('\n') : ''}
        rows={Math.min(Math.max(keys.length, 3), 12)}
      />
    </ToolPage>
  )
}
