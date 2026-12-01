import { expect, it } from 'vitest'
import { toolModules } from './index'
import { validateModules } from './registry'

it('every tool folder has a valid, unique descriptor', () =>
  expect(validateModules(toolModules)).toEqual([]))
