import { useState } from 'react'
import { Button, Panels, TextInput, ToolPage, ValueOutput, relativeTime, useNow } from '@/kit'
import tool from './index'
import { describeInstant, parseDate, parseTimestamp } from './logic'

const section = 'flex min-w-0 flex-col gap-2.5'
const heading = 'font-heading text-base font-semibold'

export default function Tool() {
  const [stamp, setStamp] = useState('')
  const [date, setDate] = useState('')
  const now = useNow(30_000)

  const stampBlank = stamp.trim() === ''
  const parsedStamp = stampBlank ? null : parseTimestamp(stamp)
  const instant = parsedStamp?.ok ? describeInstant(parsedStamp.value.ms) : null

  const dateBlank = date.trim() === ''
  const parsedDate = dateBlank ? null : parseDate(date)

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
            <p className="text-sm text-muted-foreground">No offset means your local time</p>
          </div>
          <ValueOutput label="Seconds" value={parsedDate?.ok ? String(parsedDate.value.seconds) : ''} />
          <ValueOutput label="Milliseconds" value={parsedDate?.ok ? String(parsedDate.value.milliseconds) : ''} />
        </section>
      </Panels>
    </ToolPage>
  )
}
