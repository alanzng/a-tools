import { OptionSelect, Stack, TextInput, ToolPage, ValueOutput, useToolOption } from '@/kit'
import { useEffect, useState } from 'react'
import { describeCron, describeFields } from './describe'
import tool from './index'
import { parseCron } from './parse'
import { formatRun, nextRuns } from './runs'
import { SyntaxHint } from './SyntaxHint'

const ZONE_OPTIONS = [
  { value: 'utc' as const, label: 'UTC' },
  { value: 'local' as const, label: 'Local' },
]

export default function Tool() {
  const [input, setInput] = useState('')
  const [zone, setZone] = useToolOption<'utc' | 'local'>(tool.slug, 'zone', 'utc')

  const [now, setNow] = useState(() => new Date())
  const active = input.trim() !== ''

  // Keep "next runs" current: refresh at each minute boundary while there is input.
  useEffect(() => {
    if (!active) return
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      const t = new Date()
      setNow(t)
      timer = setTimeout(schedule, 60_000 - (t.getTime() % 60_000) + 50)
    }
    timer = setTimeout(schedule, 60_000 - (Date.now() % 60_000) + 50)
    return () => clearTimeout(timer)
  }, [active])

  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const scheduleZone = zone === 'utc' ? 'UTC' : localZone

  const blank = input.trim() === ''
  const parsed = blank ? null : parseCron(input)
  const runs = parsed?.ok ? nextRuns(parsed.value, now, 5, scheduleZone) : null
  const error = parsed && !parsed.ok ? parsed.error : runs && !runs.ok ? runs.error : null
  const schedule = parsed?.ok ? parsed.value : null
  const dates = runs?.ok ? runs.value : null

  return (
    <ToolPage tool={tool}>
      <Stack>
        <div className="flex min-w-0 flex-col gap-3">
          <TextInput
            label="Cron expression"
            value={input}
            onChange={(v) => {
              setNow(new Date())
              setInput(v)
            }}
            autoFocus
            singleLine
            placeholder="0 3 * * 1-5"
            error={error}
          />
          <OptionSelect label="Schedule runs in" value={zone} onChange={setZone} options={ZONE_OPTIONS} />
          <ValueOutput
            label="Description"
            value={schedule && !error ? `${describeCron(schedule)} (${zone === 'utc' ? 'UTC' : 'local time'})` : ''}
          />
          {schedule && dates ? (
            <>
              <dl className="grid grid-cols-[auto_auto_1fr] gap-x-4 gap-y-1 text-sm">
                {describeFields(schedule).map((f) => (
                  <div key={f.label} className="contents">
                    <dt className="font-semibold">{f.label}</dt>
                    <dd className="text-muted-foreground">{f.source}</dd>
                    <dd>{f.meaning}</dd>
                  </div>
                ))}
              </dl>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm whitespace-nowrap tabular-nums">
                  <caption className="pb-1 text-left text-xs font-semibold text-muted-foreground">Next 5 runs</caption>
                  <thead>
                    <tr className="border-b border-border text-left">
                      <th scope="col" className="py-1 pr-3 font-semibold">#</th>
                      <th scope="col" className="py-1 pr-3 font-semibold">UTC</th>
                      <th scope="col" className="py-1 font-semibold">Local</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dates.map((at, i) => {
                      const local = formatRun(at, localZone)
                      return (
                        <tr key={at.getTime()} className="border-b border-border">
                          <td className="py-1 pr-3 text-muted-foreground">{i + 1}</td>
                          <td className="py-1 pr-3">{formatRun(at, 'UTC').text}</td>
                          <td className="py-1">
                            {local.text} <span className="text-muted-foreground">{local.offset}</span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
          <SyntaxHint
            onPick={(expression) => {
              setNow(new Date())
              setInput(expression)
            }}
          />
        </div>
      </Stack>
    </ToolPage>
  )
}
