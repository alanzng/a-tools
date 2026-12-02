import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Star } from 'lucide-react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CopyButton,
  JsonOutput,
  OptionNumber,
  OptionSelect,
  OptionToggle,
  Panels,
  Stack,
  TextInput,
  TextOutput,
  ToolPage,
  ValueOutput,
  offsetOf,
  type ToolDescriptor,
} from '@/kit'

const fixtureTool: ToolDescriptor = {
  slug: 'fixture',
  name: 'Fixture',
  description: 'A fixture tool',
  category: 'encoding',
  keywords: [],
  icon: Star,
  component: async () => ({ default: () => null }),
}

describe('kit components', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('ToolPage shows the tool and toggles its favourite state', async () => {
    const user = userEvent.setup()
    render(
      <ToolPage tool={fixtureTool}>
        <p>body</p>
      </ToolPage>,
    )
    expect(screen.getByRole('heading', { name: 'Fixture' })).toBeInTheDocument()
    expect(screen.getByText('A fixture tool')).toBeInTheDocument()
    expect(document.title).toBe('Fixture · a-tools')
    await user.click(screen.getByRole('button', { name: 'Add to favourites' }))
    expect(screen.getByRole('button', { name: 'Remove from favourites' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(localStorage.getItem('a-tools:favourites')).toBe('["fixture"]')
  })

  it('TextInput reports typing, clears, and focuses when asked', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<TextInput label="Token" value="abc" onChange={onChange} autoFocus />)
    expect(screen.getByLabelText('Token')).toHaveFocus()
    await user.type(screen.getByLabelText('Token'), 'd')
    expect(onChange).toHaveBeenCalledWith('abcd')
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(onChange).toHaveBeenCalledWith('')
  })

  it('TextInput pastes from the clipboard', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<TextInput label="Token" value="" onChange={onChange} />)
    await navigator.clipboard.writeText('pasted')
    await user.click(screen.getByRole('button', { name: 'Paste' }))
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('pasted'))
  })

  it('TextInput ignores a denied paste', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<TextInput label="Token" value="" onChange={onChange} />)
    vi.spyOn(navigator.clipboard, 'readText').mockRejectedValue(new Error('denied'))
    await user.click(screen.getByRole('button', { name: 'Paste' }))
    expect(onChange).not.toHaveBeenCalled()
    expect(await screen.findByText(/Paste blocked/)).toBeInTheDocument()
  })

  it('TextInput can undo a Clear until the user types again', async () => {
    const user = userEvent.setup()
    function Harness() {
      const [v, setV] = useState('big input')
      return <TextInput label="Body" value={v} onChange={setV} />
    }
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.getByLabelText('Body')).toHaveValue('')
    expect(screen.getByLabelText('Body')).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Undo clear' }))
    expect(screen.getByLabelText('Body')).toHaveValue('big input')
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    await user.type(screen.getByLabelText('Body'), 'x')
    expect(screen.queryByRole('button', { name: 'Undo clear' })).toBeNull()
  })

  it('TextInput moves the cursor to a positioned error and links the error to the field', async () => {
    const user = userEvent.setup()
    const value = '{\n  "é": 1,,\n}'
    render(
      <TextInput label="JSON" value={value} onChange={() => {}} error={{ message: 'Bad', line: 2, column: 10 }} />,
    )
    const field = screen.getByLabelText('JSON') as HTMLTextAreaElement
    expect(field).toHaveAccessibleDescription(/Line 2, column 10: Bad/)
    await user.click(screen.getByRole('button', { name: 'Go to error' }))
    expect(field).toHaveFocus()
    expect(field.selectionStart).toBe(value.indexOf(',,') + 1)
  })

  it('TextInput has no Go to error without a position', () => {
    render(<TextInput label="X" value="a" onChange={() => {}} error={{ message: 'Bad' }} />)
    expect(screen.queryByRole('button', { name: 'Go to error' })).toBeNull()
  })

  it('single-line TextInput submits on Enter without inserting a newline', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    function Harness() {
      const [v, setV] = useState('')
      return <TextInput label="IP" value={v} onChange={setV} singleLine onSubmit={onSubmit} />
    }
    render(<Harness />)
    await user.type(screen.getByLabelText('IP'), '1.1.1.1{Enter}')
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('IP')).toHaveValue('1.1.1.1')
    expect(screen.getByLabelText('IP').tagName).toBe('INPUT')
  })

  it('ValueOutput shows a labelled value with a copy button', async () => {
    const user = userEvent.setup()
    render(<ValueOutput label="SHA-1" value="abc123" />)
    expect(screen.getByLabelText('SHA-1')).toHaveValue('abc123')
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await navigator.clipboard.readText()).toBe('abc123')
  })

  it('ToolPage says whether the tool uses the network', () => {
    const { unmount } = render(<ToolPage tool={fixtureTool}>x</ToolPage>)
    expect(screen.getByText(/Runs in your browser/)).toBeInTheDocument()
    unmount()
    render(
      <ToolPage tool={fixtureTool} network="example.test">
        x
      </ToolPage>,
    )
    expect(screen.getByText('Contacts example.test, only when you click')).toBeInTheDocument()
  })

  it('TextInput shows an error with its position', () => {
    render(
      <TextInput
        label="JSON"
        value="{"
        onChange={() => {}}
        error={{ message: 'Unexpected end', line: 1, column: 2 }}
      />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Line 1, column 2: Unexpected end')
  })

  it('TextInput and TextOutput show a focus ring on their card when focused', () => {
    render(
      <>
        <TextInput label="In" value="" onChange={() => {}} />
        <TextOutput label="Out" value="" />
      </>,
    )
    for (const label of ['In', 'Out']) {
      const card = screen.getByLabelText(label).parentElement
      expect(card).toHaveClass('focus-within:ring-3', 'focus-within:ring-ring/50')
    }
  })

  it('ErrorNote shows only the message without a position', () => {
    render(<TextInput label="JSON" value="" onChange={() => {}} error={{ message: 'Bad' }} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/^Bad$/)
  })

  it('TextOutput is a labelled read-only area with a copy button', async () => {
    const user = userEvent.setup()
    render(<TextOutput label="Result" value="out" />)
    const area = screen.getByLabelText('Result')
    expect(area).toHaveAttribute('readonly')
    expect(area).toHaveValue('out')
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await navigator.clipboard.readText()).toBe('out')
  })

  it('Panels and Stack render their children', () => {
    render(
      <Panels>
        <Stack>
          <p>one</p>
          <p>two</p>
        </Stack>
      </Panels>,
    )
    expect(screen.getByText('one')).toBeInTheDocument()
    expect(screen.getByText('two')).toBeInTheDocument()
  })

  it('CopyButton copies and confirms', async () => {
    const user = userEvent.setup()
    render(<CopyButton value="hello" />)
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await navigator.clipboard.readText()).toBe('hello')
    expect(screen.getByRole('button')).toHaveTextContent('Copied')
  })

  it('CopyButton reports failure without throwing when the clipboard is unavailable', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    render(<CopyButton value="hello" />)
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await screen.findByText('Copy failed')).toBeInTheDocument()
  })

  it('CopyButton reverts to its label after 1.5 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(<CopyButton value="hello" />)
      await user.click(screen.getByRole('button', { name: 'Copy' }))
      expect(await screen.findByText('Copied')).toBeInTheDocument()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600)
      })
      expect(screen.getByRole('button')).toHaveTextContent('Copy')
      expect(screen.getByRole('button')).not.toHaveTextContent('Copied')
    } finally {
      vi.useRealTimers()
    }
  })

  it('CopyButton is disabled with nothing to copy', () => {
    render(<CopyButton value="" />)
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled()
  })

  it('OptionToggle reports the new state', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<OptionToggle label="Pretty" checked={false} onChange={onChange} />)
    await user.click(screen.getByRole('switch', { name: 'Pretty' }))
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('OptionNumber clamps to its range', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<OptionNumber label="Count" value={5} onChange={onChange} min={1} max={100} />)
    await user.clear(screen.getByLabelText('Count'))
    await user.type(screen.getByLabelText('Count'), '500')
    expect(onChange).toHaveBeenLastCalledWith(100)
  })

  it('OptionNumber falls back to min for empty input', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<OptionNumber label="Count" value={5} onChange={onChange} min={1} max={100} />)
    await user.clear(screen.getByLabelText('Count'))
    expect(onChange).toHaveBeenLastCalledWith(1)
  })

  it('OptionNumber lets a cleared field accept a fresh number', async () => {
    const user = userEvent.setup()
    function Harness() {
      const [n, setN] = useState(10)
      return <OptionNumber label="Count" value={n} onChange={setN} min={1} max={100} />
    }
    render(<Harness />)
    await user.clear(screen.getByLabelText('Count'))
    await user.type(screen.getByLabelText('Count'), '3')
    expect(screen.getByLabelText('Count')).toHaveValue('3')
  })

  it('OptionSelect reports the chosen option', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <OptionSelect
        label="Mode"
        value="encode"
        onChange={onChange}
        options={[
          { value: 'encode', label: 'Encode' },
          { value: 'decode', label: 'Decode' },
        ]}
      />,
    )
    expect(screen.getByRole('radio', { name: 'Encode' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Decode' }))
    expect(onChange).toHaveBeenCalledWith('decode')
  })

  it('TextOutput soft-wraps by default and keeps lines whole with wrap={false}', () => {
    render(
      <>
        <TextOutput label="Wrapped" value="x" />
        <TextOutput label="Code" value="x" wrap={false} />
      </>,
    )
    expect(screen.getByLabelText('Wrapped')).toHaveAttribute('wrap', 'soft')
    expect(screen.getByLabelText('Code')).toHaveAttribute('wrap', 'off')
  })

  it('text fields opt out of grammar-checker extensions and size from rows', () => {
    render(
      <>
        <TextInput label="In" value="" onChange={() => {}} rows={4} />
        <TextOutput label="Out" value="" />
      </>,
    )
    for (const name of ['In', 'Out']) {
      const field = screen.getByLabelText(name)
      expect(field).toHaveAttribute('data-gramm', 'false')
      expect(field).toHaveAttribute('data-enable-grammarly', 'false')
    }
    expect(screen.getByLabelText('In').style.minHeight).toBe('calc(4lh + 0.75rem)')
  })
})

describe('offsetOf', () => {
  it('maps a 1-based line and code-point column to a UTF-16 offset', () => {
    expect(offsetOf('ab\ncd', 1, 1)).toBe(0)
    expect(offsetOf('ab\ncd', 2, 2)).toBe(4)
    expect(offsetOf('😀x\ny', 1, 2)).toBe(2)
  })
  it('clamps positions past the end', () => {
    expect(offsetOf('ab', 9, 9)).toBe(2)
  })
})

describe('JsonOutput', () => {
  it('colours keys only and keeps the exact text', () => {
    const value = '{\n  "name": "Alice"\n}'
    render(<JsonOutput label="Formatted" value={value} />)
    const box = screen.getByRole('region', { name: 'Formatted' })
    expect(box).toHaveAttribute('tabindex', '0')
    expect(box.textContent).toBe(value)
    expect([...box.querySelectorAll('.text-primary')].map((e) => e.textContent)).toEqual(['"name"'])
  })

  it('renders plain text above 200,000 characters', () => {
    const value = `{"k": "${'x'.repeat(200_000)}"}`
    render(<JsonOutput label="Big" value={value} />)
    const box = screen.getByRole('region', { name: 'Big' })
    expect(box.querySelector('.text-primary')).toBeNull()
    expect(box.textContent).toBe(value)
  })

  it('with an empty value is labelled and Copy is disabled', () => {
    render(<JsonOutput label="Empty" value="" />)
    expect(screen.getByRole('region', { name: 'Empty' }).textContent).toBe('')
    expect(screen.getByRole('button', { name: /copy/i })).toBeDisabled()
  })

  it('Ctrl/Cmd+A selects only the JSON, not the whole page', () => {
    const value = '{\n  "a": 1\n}'
    render(
      <>
        <p>page text</p>
        <JsonOutput label="Sel" value={value} />
      </>,
    )
    const box = screen.getByRole('region', { name: 'Sel' })
    box.focus()
    fireEvent.keyDown(box, { key: 'a', metaKey: true })
    expect(window.getSelection()?.toString()).toBe(value)
    window.getSelection()?.removeAllRanges()
    fireEvent.keyDown(box, { key: 'a', ctrlKey: true })
    expect(window.getSelection()?.toString()).toBe(value)
  })
})
