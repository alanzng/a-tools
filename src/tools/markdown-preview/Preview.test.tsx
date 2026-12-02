import { expect, it } from 'vitest'
import { Preview } from './Preview'

// Without memo, every keystroke re-parses the previous (deferred) Markdown synchronously, so
// useDeferredValue in Tool cannot keep typing responsive on long LLM output.
it('is memoized so deferred rendering can skip it', () => {
  expect((Preview as unknown as { $$typeof: symbol }).$$typeof).toBe(Symbol.for('react.memo'))
})
