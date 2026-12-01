// @vitest-environment node
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint()

async function errors(code: string, filePath: string) {
  const [res] = await eslint.lintText(code, { filePath })
  return (res?.messages ?? []).filter((m) => m.ruleId === 'no-restricted-imports')
}

describe('import boundaries', () => {
  it('a tool may import from the kit and its own folder', async () => {
    expect(
      await errors(`import { ok } from '@/kit'; import { x } from './logic';`, 'src/tools/demo/Tool.tsx'),
    ).toEqual([])
  })

  it.each([
    `'../base64/logic'`,
    `'@/tools/base64/logic'`,
    `'@/app/routes'`,
    `'@/registry'`,
    `'@/components/ui/button'`,
    `'@/kit/prefs'`,
    `'@/lib/utils'`,
    `'@/test/renderApp'`,
    `'@/index.css'`,
  ])('a tool may not import from %s', async (spec) => {
    expect(await errors(`import x from ${spec};`, 'src/tools/demo/Tool.tsx')).toHaveLength(1)
  })

  it('the kit may not import from app, registry or tools', async () => {
    expect(await errors(`import x from '@/app/routes';`, 'src/kit/ToolPage.tsx')).toHaveLength(1)
  })
})
