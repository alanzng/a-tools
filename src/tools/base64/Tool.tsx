import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import {
  Button,
  OptionSelect,
  OptionToggle,
  Panels,
  TextInput,
  TextOutput,
  ToolPage,
  useToolOption,
} from '@/kit'
import tool from './index'
import { decodeBase64, encodeBase64 } from './logic'

type Mode = 'encode' | 'decode'

export default function Tool() {
  const [input, setInput] = useState('')
  const [mode, setMode] = useToolOption<Mode>(tool.slug, 'mode', 'encode')
  const [urlSafe, setUrlSafe] = useToolOption(tool.slug, 'urlSafe', false)

  const decoded = mode === 'decode' && input.trim() !== '' ? decodeBase64(input) : null
  const output =
    mode === 'encode' ? encodeBase64(input, { urlSafe }) : decoded?.ok ? decoded.value : ''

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
        {mode === 'encode' ? (
          <OptionToggle label="URL-safe" checked={urlSafe} onChange={setUrlSafe} />
        ) : null}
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
          error={decoded && !decoded.ok ? decoded.error : null}
        />
        <TextOutput label="Output" value={output} />
      </Panels>
    </ToolPage>
  )
}
