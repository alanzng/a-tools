import { useState } from 'react'
import { Stack, TextInput, TextOutput, ToolPage } from '@/kit'
import tool from './index'
import { describeInstant, parseDate, parseTimestamp } from './logic'

export default function Tool() {
  const [stamp, setStamp] = useState('')
  const [date, setDate] = useState('')

  const stampBlank = stamp.trim() === ''
  const parsedStamp = stampBlank ? null : parseTimestamp(stamp)
  const instant = parsedStamp?.ok ? describeInstant(parsedStamp.value.ms) : null

  const dateBlank = date.trim() === ''
  const parsedDate = dateBlank ? null : parseDate(date)

  return (
    <ToolPage tool={tool}>
      <Stack>
        <section aria-labelledby="ts-to-date" className="flex min-w-0 flex-col gap-3">
          <h2 id="ts-to-date" className="font-heading text-base font-semibold">
            Timestamp to date
          </h2>
          <TextInput
            label="Timestamp"
            value={stamp}
            onChange={setStamp}
            autoFocus
            rows={1}
            error={parsedStamp && !parsedStamp.ok ? parsedStamp.error : null}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setStamp(String(Math.floor(Date.now() / 1000)))}
              className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Now
            </button>
            {parsedStamp?.ok ? (
              <p className="text-sm text-muted-foreground">
                {parsedStamp.value.unit === 'seconds' ? 'Read as seconds' : 'Read as milliseconds'}
              </p>
            ) : null}
          </div>
          <TextOutput label="Local" value={instant?.local ?? ''} rows={1} />
          <TextOutput label="UTC" value={instant?.utc ?? ''} rows={1} />
          <TextOutput label="ISO 8601" value={instant?.iso ?? ''} rows={1} />
        </section>

        <section aria-labelledby="date-to-ts" className="flex min-w-0 flex-col gap-3">
          <h2 id="date-to-ts" className="font-heading text-base font-semibold">
            Date to timestamp
          </h2>
          <TextInput
            label="Date"
            value={date}
            onChange={setDate}
            placeholder="2026-12-01T10:30:00Z"
            rows={1}
            error={parsedDate && !parsedDate.ok ? parsedDate.error : null}
          />
          <p className="text-sm text-muted-foreground">No offset means your local time</p>
          <TextOutput label="Seconds" value={parsedDate?.ok ? String(parsedDate.value.seconds) : ''} rows={1} />
          <TextOutput label="Milliseconds" value={parsedDate?.ok ? String(parsedDate.value.milliseconds) : ''} rows={1} />
        </section>
      </Stack>
    </ToolPage>
  )
}
