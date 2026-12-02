import { useState } from 'react'
import { Panels, TextInput, ToolPage } from '@/kit'
import tool from './index'

export default function Tool() {
  const [input, setInput] = useState('')
  return (
    <ToolPage tool={tool}>
      <Panels>
        <TextInput label="Markdown" value={input} onChange={setInput} autoFocus />
      </Panels>
    </ToolPage>
  )
}
