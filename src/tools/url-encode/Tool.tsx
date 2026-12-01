import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { Button, OptionSelect, Panels, TextInput, TextOutput, ToolPage, useToolOption } from '@/kit'
import tool from './index'
import { decodeUrl, encodeUrl } from './logic'

type Mode = 'encode' | 'decode'

export default function Tool() {
  const [input, setInput] = useState('')
  const [mode, setMode] = useToolOption<Mode>(tool.slug, 'mode', 'encode')

  const result =
    input === '' ? null : mode === 'encode' ? encodeUrl(input) : decodeUrl(input)

  const output = result?.ok ? result.value : ''

  // Feed the output back in and flip the mode, for a quick round trip.
  const swap = () => {
    setInput(output)
    setMode(mode === 'encode' ? 'decode' : 'encode')
  }

  return (
    <ToolPage tool={tool}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <OptionSelect
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'encode', label: 'Encode' },
            { value: 'decode', label: 'Decode' },
          ]}
        />
        <Button type="button" variant="outline" size="sm" disabled={output === ''} onClick={swap}>
          <ArrowLeftRight aria-hidden />
          Swap
        </Button>
      </div>
      <Panels>
        <TextInput
          label="Input"
          value={input}
          onChange={setInput}
          autoFocus
          error={result && !result.ok ? result.error : null}
        />
        <TextOutput label="Output" value={output} />
      </Panels>
    </ToolPage>
  )
}
