import { useEffect, useId, useState } from 'react'
import { ArrowLeftRight, Eye, EyeOff } from 'lucide-react'
import {
  Button,
  ErrorNote,
  OptionSelect,
  Panels,
  TextInput,
  TextOutput,
  ToolPage,
  fieldText,
  noGrammarCheck,
  useToolOption,
  type Result,
  type ToolError,
} from '@/kit'
import tool from './index'
import { convertLines, cryptoAvailable, type Mode } from './logic'

const LABELS: Record<Mode, { input: string; output: string }> = {
  encrypt: { input: 'UUIDs, one per line', output: 'Encrypted IDs' },
  decrypt: { input: 'Encrypted IDs, one per line', output: 'UUIDs' },
}

/** Results together with exactly what produced them, so stale ones are never shown. */
interface Conversion {
  input: string
  secret: string
  mode: Mode
  rows: Array<Result<string>>
}

/** The first bad line's error, with a count of the others. */
function firstError(rows: Array<Result<string>>): ToolError | null {
  const errors = rows.flatMap((r) => (r.ok ? [] : [r.error]))
  const [first] = errors
  if (!first) return null
  const more = errors.length - 1
  if (more === 0) return first
  return { ...first, message: `${first.message} (${more} more bad ${more === 1 ? 'line' : 'lines'})` }
}

function SecretField({ value, onChange }: { value: string; onChange(v: string): void }) {
  const id = useId()
  const [show, setShow] = useState(false)
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted px-2 py-0.5">
        <label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
          Secret
        </label>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-label={show ? 'Hide secret' : 'Show secret'}
          onClick={() => setShow(!show)}
        >
          {show ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          {show ? 'Hide' : 'Show'}
        </Button>
      </div>
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        autoComplete="off"
        {...noGrammarCheck}
        className={`h-9 w-full min-w-0 bg-transparent px-2 outline-none md:h-8 ${fieldText}`}
      />
    </div>
  )
}

export default function Tool() {
  const [input, setInput] = useState('')
  const [secret, setSecret] = useState('')
  const [storedMode, setMode] = useToolOption<unknown>(tool.slug, 'mode', 'encrypt')
  const mode: Mode = storedMode === 'decrypt' ? 'decrypt' : 'encrypt'
  const [conversion, setConversion] = useState<Conversion | null>(null)
  const [available] = useState(cryptoAvailable)

  const hasIds = input.trim() !== ''
  const ready = available && hasIds && secret !== ''

  useEffect(() => {
    if (!ready) return
    let cancelled = false
    void convertLines(input, secret, mode).then((rows) => {
      if (!cancelled) setConversion({ input, secret, mode, rows })
    })
    return () => {
      cancelled = true
    }
  }, [ready, input, secret, mode])

  const current =
    ready && conversion?.input === input && conversion.secret === secret && conversion.mode === mode
  const rows = current ? conversion.rows : []
  const values = rows.map((r) => (r.ok ? r.value : ''))
  const output = values.some((v) => v !== '') ? values.join('\n') : ''
  const error = firstError(rows)

  // Feed the output back in and flip the mode, for a quick round trip.
  const swap = () => {
    setInput(output)
    setMode(mode === 'encrypt' ? 'decrypt' : 'encrypt')
  }

  return (
    <ToolPage tool={tool}>
      {available ? null : <ErrorNote error={{ message: 'This tool needs a secure (HTTPS) page' }} />}
      <SecretField value={secret} onChange={setSecret} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <OptionSelect
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'encrypt', label: 'Encrypt' },
            { value: 'decrypt', label: 'Decrypt' },
          ]}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={output === '' || error !== null}
          onClick={swap}
        >
          <ArrowLeftRight aria-hidden />
          Swap
        </Button>
      </div>
      {hasIds && secret === '' ? (
        <p className="text-xs text-muted-foreground">Enter the secret to see results.</p>
      ) : null}
      {mode === 'decrypt' ? (
        <p className="text-xs text-muted-foreground">
          A wrong secret gives a valid-looking but wrong UUID, not an error.
        </p>
      ) : null}
      <Panels>
        <TextInput label={LABELS[mode].input} value={input} onChange={setInput} autoFocus error={error} />
        <TextOutput label={LABELS[mode].output} value={output} />
      </Panels>
    </ToolPage>
  )
}
