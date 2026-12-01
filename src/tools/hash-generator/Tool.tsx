import { useEffect, useRef, useState } from 'react'
import { ErrorNote, Stack, TextInput, ToolPage, ValueOutput } from '@/kit'
import tool from './index'
import { ALGORITHMS, hashText, shaAvailable, type Algorithm } from './logic'

type Hashes = Record<Algorithm, string>

const EMPTY: Hashes = { 'MD5': '', 'SHA-1': '', 'SHA-256': '', 'SHA-512': '' }

export default function Tool() {
  const [text, setText] = useState('')
  const [hashes, setHashes] = useState<Hashes>(EMPTY)
  const latest = useRef(0)

  useEffect(() => () => void (latest.current = -1), [])

  function onChange(value: string) {
    setText(value)
    const id = ++latest.current
    if (value === '') {
      setHashes(EMPTY)
      return
    }
    hashText(value)
      .then((result) => {
        if (latest.current === id) setHashes(result)
      })
      .catch(() => {
        if (latest.current === id) setHashes(EMPTY)
      })
  }

  return (
    <ToolPage tool={tool}>
      <TextInput label="Text" value={text} onChange={onChange} autoFocus rows={6} />
      {text !== '' && !shaAvailable() ? (
        <ErrorNote error={{ message: 'SHA hashes need a secure (HTTPS) page' }} />
      ) : null}
      <Stack>
        {ALGORITHMS.map((a) => (
          <ValueOutput key={a} label={a} value={hashes[a]} />
        ))}
      </Stack>
    </ToolPage>
  )
}
