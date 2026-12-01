import { useState } from 'react'
import { OptionSelect, Panels, TextInput, TextOutput, ToolPage, useToolOption } from '@/kit'
import tool from './index'
import { decodeUrl, encodeUrl } from './logic'

type Mode = 'encode' | 'decode'

export default function Tool() {
  const [input, setInput] = useState('')
  const [mode, setMode] = useToolOption<Mode>(tool.slug, 'mode', 'encode')

  const result =
    input === '' ? null : mode === 'encode' ? encodeUrl(input) : decodeUrl(input)

  return (
    <ToolPage tool={tool}>
      <OptionSelect
        label="Mode"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'encode', label: 'Encode' },
          { value: 'decode', label: 'Decode' },
        ]}
      />
      <Panels>
        <TextInput
          label="Input"
          value={input}
          onChange={setInput}
          autoFocus
          error={result && !result.ok ? result.error : null}
        />
        <TextOutput label="Output" value={result?.ok ? result.value : ''} />
      </Panels>
    </ToolPage>
  )
}
