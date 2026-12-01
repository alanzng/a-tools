import { useState } from 'react'
import { Panels, TextInput, TextOutput, ToolPage } from '@/kit'
import tool from './index'
import { transform } from './logic'

export default function Tool() {
  const [input, setInput] = useState('')
  const result = transform(input)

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
