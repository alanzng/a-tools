// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { validateModules } from '@/registry/registry'
import { createTool } from './new-tool.mjs'

const root = path.resolve('.tmp-generator-test')

describe('createTool', () => {
  beforeEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
    fs.mkdirSync(path.join(root, 'src/tools'), { recursive: true })
  })
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }))

  it('creates the five files', () => {
    const dir = createTool(root, 'demo-tool')
    expect(fs.readdirSync(dir).sort()).toEqual([
      'Tool.test.tsx',
      'Tool.tsx',
      'index.ts',
      'logic.test.ts',
      'logic.ts',
    ])
  })

  it('generates a descriptor that passes registry validation', async () => {
    const dir = createTool(root, 'demo-tool')
    const mod = await import(/* @vite-ignore */ path.join(dir, 'index.ts'))
    expect(mod.default.name).toBe('Demo Tool')
    expect(validateModules({ '../tools/demo-tool/index.ts': mod })).toEqual([])
  })

  it('refuses to overwrite an existing tool', () => {
    createTool(root, 'demo-tool')
    expect(() => createTool(root, 'demo-tool')).toThrow(/already exists/)
  })

  it.each(['Demo', 'demo_tool', '-demo', 'demo-', 'demo--tool', '9tool', ''])(
    'rejects the slug %j',
    (slug) => {
      expect(() => createTool(root, slug)).toThrow(/lowercase kebab-case/)
    },
  )
})
