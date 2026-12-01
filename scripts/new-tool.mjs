import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SLUG = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/

const titleCase = (slug) =>
  slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')

const files = (slug) => ({
  'index.ts': `import { Wrench } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: '${slug}',
  name: '${titleCase(slug)}',
  description: 'Describe what this tool does.',
  category: 'converters',
  keywords: [],
  icon: Wrench,
  component: () => import('./Tool'),
}

export default tool
`,
  'Tool.tsx': `import { useState } from 'react'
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
`,
  'logic.ts': `import { ok, type Result } from '@/kit'

export function transform(input: string): Result<string> {
  return ok(input)
}
`,
  'logic.test.ts': `import { describe, expect, it } from 'vitest'
import { ok } from '@/kit'
import { transform } from './logic'

describe('transform', () => {
  it('returns the input unchanged', () => {
    expect(transform('a')).toEqual(ok('a'))
  })
})
`,
  'Tool.test.tsx': `import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import Tool from './Tool'

it('shows the input in the output', async () => {
  render(
    <MemoryRouter>
      <Tool />
    </MemoryRouter>,
  )
  await userEvent.type(screen.getByLabelText('Input'), 'abc')
  expect(screen.getByLabelText('Output')).toHaveValue('abc')
})
`,
})

export function createTool(projectRoot, slug) {
  if (!SLUG.test(slug)) {
    throw new Error(`Invalid slug "${slug}": use lowercase kebab-case, e.g. "my-tool".`)
  }
  const dir = path.join(projectRoot, 'src/tools', slug)
  if (fs.existsSync(dir)) throw new Error(`Tool "${slug}" already exists at ${dir}.`)
  fs.mkdirSync(dir, { recursive: true })
  for (const [name, content] of Object.entries(files(slug))) {
    fs.writeFileSync(path.join(dir, name), content)
  }
  return dir
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(createTool(process.cwd(), process.argv[2] ?? ''))
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}
