import { useId, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

export function OptionToggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange(v: boolean): void
}) {
  const id = useId()
  return (
    <div className="flex items-center gap-2">
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={(v) => onChange(v)}
        // --input is the field background here, not a border colour, so the off track uses --border.
        className="data-unchecked:bg-border dark:data-unchecked:bg-border"
      />
      <Label htmlFor={id}>{label}</Label>
    </div>
  )
}

export function OptionSelect<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange(v: T): void
  options: Array<{ value: T; label: string }>
}) {
  const name = useId()
  const labelId = useId()
  return (
    <div className="flex items-center gap-2">
      <span id={labelId} className="font-medium">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="inline-flex rounded-lg border border-border bg-muted p-0.5"
      >
        {options.map((o) => (
          <label
            key={o.value}
            className="cursor-pointer rounded-md px-2 py-1 text-xs has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {o.label}
          </label>
        ))}
      </div>
    </div>
  )
}

export function OptionNumber({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string
  value: number
  onChange(v: number): void
  min: number
  max: number
}) {
  const id = useId()
  const clamp = (n: number) => Math.min(max, Math.max(min, n))
  const parse = (s: string) => {
    const n = Number.parseInt(s, 10)
    return Number.isNaN(n) ? min : clamp(n)
  }
  const [draft, setDraft] = useState(String(value))

  // Re-sync from the prop only when it changed and the draft no longer maps to it.
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    if (parse(draft) !== value) setDraft(String(value))
  }

  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={draft}
        className="h-7 w-20 border-border font-mono"
        onChange={(e) => {
          setDraft(e.target.value)
          onChange(parse(e.target.value))
        }}
        onBlur={() => setDraft(String(value))}
      />
    </div>
  )
}
