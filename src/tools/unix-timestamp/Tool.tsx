import { useState } from 'react'
import { Button, OptionSelect, Panels, TextInput, ToolPage, ValueOutput, relativeTime, useNow, useToolOption } from '@/kit'
import tool from './index'
import { GO_FORMATS } from './goLayout'
import { describeGo, describeInstant, parseAnyDate, parseTimestamp, type ZoneMode } from './logic'

const section = 'flex min-w-0 flex-col gap-2.5'
const heading = 'font-heading text-base font-semibold'
const ZONE_OPTIONS: Array<{ value: ZoneMode; label: string }> = [
  { value: 'utc', label: 'UTC' },
  { value: 'local', label: 'Local' },
]

export default function Tool() {
  const [stamp, setStamp] = useState('')
  const [date, setDate] = useState('')
  const now = useNow(30_000)
  const [zone, setZone] = useToolOption<ZoneMode>(tool.slug, 'goZone', 'utc')

  const stampBlank = stamp.trim() === ''
  const parsedStamp = stampBlank ? null : parseTimestamp(stamp)
  const instant = parsedStamp?.ok ? describeInstant(parsedStamp.value.ms) : null
  const goRows = parsedStamp?.ok
    ? describeGo(parsedStamp.value.ms, zone)
    : GO_FORMATS.map((f) => ({ name: f.name, value: '' }))

  const dateBlank = date.trim() === ''
  const parsedDate = dateBlank ? null : parseAnyDate(date)

  return (
    <ToolPage tool={tool}>
      <Panels>
        <section aria-labelledby="ts-to-date" className={section}>
          <h2 id="ts-to-date" className={heading}>
            Timestamp to date
          </h2>
          <TextInput
            label="Timestamp"
            value={stamp}
            onChange={setStamp}
            autoFocus
            singleLine
            placeholder="1796121000"
            error={parsedStamp && !parsedStamp.ok ? parsedStamp.error : null}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" size="sm" onClick={() => setStamp(String(Math.floor(Date.now() / 1000)))}>
              Now
            </Button>
            {parsedStamp?.ok ? (
              <p className="text-sm text-muted-foreground">
                {parsedStamp.value.unit === 'seconds' ? 'Read as seconds' : 'Read as milliseconds'}
                {` · ${relativeTime(new Date(parsedStamp.value.ms), now)}`}
              </p>
            ) : null}
          </div>
          <ValueOutput label="Local" value={instant?.local ?? ''} />
          <ValueOutput label="UTC" value={instant?.utc ?? ''} />
          <ValueOutput label="ISO 8601" value={instant?.iso ?? ''} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-sm font-semibold">Go formats</h3>
            <OptionSelect label="Zone" value={zone} onChange={setZone} options={ZONE_OPTIONS} />
          </div>
          {goRows.map((row) => (
            <ValueOutput key={row.name} label={row.name} value={row.value} />
          ))}
        </section>

        <section aria-labelledby="date-to-ts" className={section}>
          <h2 id="date-to-ts" className={heading}>
            Date to timestamp
          </h2>
          <TextInput
            label="Date"
            value={date}
            onChange={setDate}
            singleLine
            placeholder="2026-12-01T10:30:00Z"
            error={parsedDate && !parsedDate.ok ? parsedDate.error : null}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" size="sm" variant="outline" onClick={() => setDate(new Date().toISOString())}>
              Now
            </Button>
            <p className="text-sm text-muted-foreground">
              {parsedDate?.ok ? `Read as ${parsedDate.value.format}` : 'ISO 8601 or a Go format · no offset means local time'}
            </p>
          </div>
          <ValueOutput label="Seconds" value={parsedDate?.ok ? String(parsedDate.value.seconds) : ''} />
          <ValueOutput label="Milliseconds" value={parsedDate?.ok ? String(parsedDate.value.milliseconds) : ''} />
        </section>
      </Panels>
    </ToolPage>
  )
}
