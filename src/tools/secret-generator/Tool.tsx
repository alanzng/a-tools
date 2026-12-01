import { useState } from 'react'
import { ok, Panels, TextInput, TextOutput, ToolPage } from '@/kit'
import tool from './index'

export default function Tool() {
  const [input, setInput] = useState('')
  const result = ok(input) // placeholder until the UI task

  return (
    <ToolPage tool={tool}>
      <Panels>
        <TextInput
          label="Input"
          value={input}
          onChange={setInput}
          autoFocus
          error={result.ok ? null : result.error}
        />
        <TextOutput label="Output" value={result.ok ? result.value : ''} />
      </Panels>
    </ToolPage>
  )
}
