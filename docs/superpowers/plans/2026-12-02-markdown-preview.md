# Markdown Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `markdown-preview` tool that renders pasted GitHub-flavoured Markdown (typically LLM output) live, without ever fetching anything the input points at.

**Architecture:** One self-contained tool folder. `react-markdown` + `remark-gfm` render Markdown straight to React elements; custom `img`, `a` and `pre` components give the image placeholder, safe links and per-block copy buttons. A small DOM helper produces the "Copy HTML" string from the rendered preview minus UI chrome.

**Tech Stack:** React 19, TypeScript strict, Tailwind v4, `react-markdown@^10`, `remark-gfm@^4`, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-02-markdown-preview-design.md`

## Global Constraints

- No network request caused by input: a real `<img>` is rendered only for `data:image/*` URLs other than `data:image/svg+xml`. No `rehype-raw`; keep react-markdown's default `urlTransform`.
- Everything lives in `src/tools/markdown-preview/`; outside it only `package.json`, `package-lock.json` and (if needed) `URL_ALLOWLIST` in `scripts/check-dist.mjs`, each entry with a comment saying it is an inert string never fetched.
- Imports: only `@/kit`, `./…` and npm packages. `react-markdown`/`remark-gfm` imported only from files reached via `import('./Tool')`, never from `index.ts`.
- Colours from tokens only. Prose font is a tool-local system sans stack (e.g. Tailwind `font-[system-ui,-apple-system,'Segoe_UI',Roboto,sans-serif]`); do **not** change `--font-sans` (it is mono by design and `tokens.test.ts` asserts that). No web fonts, no `@tailwindcss/typography`.
- Input in plain `useState`, never logged or persisted. Main input has `autoFocus`. Render from `useDeferredValue(input)`.
- Descriptor: slug `markdown-preview`, name `Markdown Preview`, description `Render Markdown (GFM) as a live preview.`, category `formatting`, icon `FileText` from `lucide-react`, keywords `['markdown', 'md', 'preview', 'render', 'gfm', 'llm', 'readme']`.
- `npm run verify` green before calling it done; check both themes in a real browser.

## Review Focus

1. **Truncated LLM output with an unclosed ``` fence** — the rest renders as one code block; no crash, copy works. (Task 2 test)
2. **Reference-style and linked images** (`![a][r]` + `[r]: https://…`, `[![badge](https://…)](https://…)`) — still placeholders, zero `<img>`. (Task 2 tests)
3. **`javascript:` links** (`[x](javascript:alert(1))`) — rendered without a `javascript:` href. (Task 2 test)
4. **Long unbroken URLs/tokens in prose** — wrap inside the pane instead of widening the page (`[overflow-wrap:anywhere]` on the preview root). (Task 2 test asserts the class)
5. **Copy HTML after edits** — copied HTML reflects the current input and contains no button/label chrome. (Task 3 test)

---

### Task 1: Scaffold, dependencies, `classifyImage`

**Files:**
- Create (via generator): `src/tools/markdown-preview/{index.ts,Tool.tsx,logic.ts,logic.test.ts,Tool.test.tsx}`
- Modify: `package.json`, `package-lock.json`

**Interfaces:**
- Produces: `classifyImage(src: string | undefined): ImageSource` where
  `type ImageSource = { kind: 'inline'; src: string } | { kind: 'blocked'; url: string }` (`url` is `src ?? ''`), exported from `logic.ts`.

- [ ] **Step 1:** `npm run new-tool markdown-preview`, then `npm install react-markdown@^10 remark-gfm@^4`. Fill `index.ts` with the descriptor from Global Constraints. Leave the generated `Tool.tsx`/`Tool.test.tsx` placeholders compiling (Task 2 replaces them).

- [ ] **Step 2: Write the failing tests in `logic.test.ts`** (replace the generated ones)

```ts
describe('classifyImage', () => {
  it('inlines raster data URLs', () => {
    expect(classifyImage('data:image/png;base64,iVBORw0KGgo=')).toEqual({ kind: 'inline', src: 'data:image/png;base64,iVBORw0KGgo=' })
    expect(classifyImage('DATA:image/jpeg;base64,/9j/')).toMatchObject({ kind: 'inline' })
  })
  it.each([
    'data:image/svg+xml;base64,PHN2Zy8+', 'DATA:IMAGE/SVG+XML,<svg/>', 'data:text/html,<b>x</b>',
    'https://x.io/c.png', 'http://x.io/c.png', '//x.io/c.png', './a.png', '/a.png', 'a.png', '',
  ])('blocks %s', (src) => {
    expect(classifyImage(src)).toEqual({ kind: 'blocked', url: src })
  })
  it('blocks undefined with an empty url', () => {
    expect(classifyImage(undefined)).toEqual({ kind: 'blocked', url: '' })
  })
  it('keeps non-ASCII URLs verbatim', () => {
    expect(classifyImage('https://例え.jp/画像.png')).toEqual({ kind: 'blocked', url: 'https://例え.jp/画像.png' })
  })
  it('ignores leading whitespace when deciding', () => {
    expect(classifyImage(' data:image/svg+xml,<svg/>')).toMatchObject({ kind: 'blocked' })
  })
})
```

- [ ] **Step 3:** Run `npx vitest run src/tools/markdown-preview/logic.test.ts` — FAIL (`classifyImage` not exported).
- [ ] **Step 4: Implement `classifyImage` in `logic.ts`.** Case-insensitive test on the trimmed string: inline iff it starts with `data:image/` and not `data:image/svg+xml`. Inline returns the original `src` untouched. No React import, never throws. Remove the generated `transform`.
- [ ] **Step 5:** Run the test — PASS. Run `npm run lint` — clean.
- [ ] **Step 6: Commit** `feat(markdown-preview): scaffold tool, add react-markdown, classifyImage`.

---

### Task 2: Rendered preview

**Files:**
- Create: `src/tools/markdown-preview/Preview.tsx`
- Modify: `src/tools/markdown-preview/Tool.tsx`, `src/tools/markdown-preview/Tool.test.tsx`

**Interfaces:**
- Consumes: `classifyImage` (Task 1); kit `ToolPage`, `Panels`, `TextInput`, `CopyButton`.
- Produces: `Preview({ markdown }: { markdown: string })`, a `forwardRef`/`ref`-prop component (React 19: plain `ref` prop) whose root element carries the rendered content. UI-only elements inside it (code-block header with language label and Copy button) carry the attribute `data-preview-chrome`. Task 3 relies on both.

- [ ] **Step 1: Write the failing tests in `Tool.test.tsx`** (replace generated). Helper: `const preview = () => screen.getByRole('region', { name: 'Preview' })`; type with `user.click(input)` + `user.paste(md)`.

  - `renders headings and GFM tables`: paste `# Title\n\n| a | b |\n|---|---|\n| 1 | 2 |` → `within(preview()).getByRole('heading', { level: 1, name: 'Title' })` and `preview().querySelector('table')` not null; input has focus on mount.
  - `empty input gives an empty preview`: `preview().textContent` is `''`; no `alert`.
  - `never creates an img for remote images`: paste each of
    `![chart](https://x.io/c.png)`,
    `![a][r]\n\n[r]: https://x.io/r.png`,
    `[![badge](https://x.io/b.svg)](https://x.io)`,
    `<img src="https://x.io/raw.png">` → `preview().querySelector('img')` is null, and for the first, preview text contains `chart` and `https://x.io/c.png`.
  - `renders data:image png inline`: `![dot](data:image/png;base64,iVBORw0KGgo=)` → one `img` with that `src` and `alt="dot"`.
  - `does not render raw HTML elements`: `<script>alert(1)</script>\n\n<b>x</b>` → no `script`, no `b` element in preview.
  - `links open in a new tab and drop javascript:`: `[ok](https://x.io) [bad](javascript:alert(1))` → `ok` link has `target="_blank"` and `rel="noopener noreferrer"`; no element in preview has an `href` starting with `javascript:`.
  - `copies a code block exactly`: paste ```` ```ts\nconst a = 1\n``` ```` → language label `ts` visible; click the block's Copy button (`within(preview()).getByRole('button', { name: /copy/i })`) → `await navigator.clipboard.readText()` equals `'const a = 1'`.
  - `unclosed fence renders as code`: paste ```` text\n\n```py\nprint(1) ```` → preview contains a `pre` whose text includes `print(1)`; no throw.
  - `wraps long tokens`: preview root has class `[overflow-wrap:anywhere]`.

- [ ] **Step 2:** Run `npx vitest run src/tools/markdown-preview` — new tests FAIL.

- [ ] **Step 3: Implement `Preview.tsx`.** `<Markdown remarkPlugins={[remarkGfm]} components={…}>`. Root: a `div` with `className` including `[overflow-wrap:anywhere]`, the system sans font class, `text-sm/6 text-foreground`, and per-element prose styles (headings scale, paragraph/list spacing, `ul` disc / `ol` decimal with padding, `blockquote` left border `border-border` + `text-muted-foreground`, table borders `border-border`, `hr`, inline `code` mono with `bg-muted` padding) — via Tailwind descendant variants on the root (`[&_h1]:…`) or per-component classes; builder's choice, tokens only.
  - `img`: `classifyImage(src)`; inline → `<img src alt className="max-w-full">`; blocked → `<span>` muted, mono, bordered: `[image: {alt || 'no alt'} — {url || 'no url'}]`.
  - `a`: spread props, `target="_blank" rel="noopener noreferrer"`, `className="text-primary underline"`.
  - `pre`: take the `code` child's `className` (`language-xxx` → label `xxx`) and its text content (concatenate string children recursively; trim one trailing `\n`). Render a bordered `bg-card` block: header `div data-preview-chrome` with the label (muted `text-xs`) and `<CopyButton value={text} />`; then `<pre className="overflow-x-auto font-mono …"><code className={className}>{text}</code></pre>`.
- [ ] **Step 4: Implement `Tool.tsx`.** `useState` input, `useDeferredValue`, `ToolPage` → `Panels` → `TextInput label="Markdown" autoFocus` and a frame matching `TextOutput`'s (rounded border `bg-card`, `bg-muted` header with label `Preview`), body `role="region"` `aria-labelledby` the label, `tabIndex={0}`, padded, scrolls with `max-h-[75dvh] overflow-auto`, containing `<Preview markdown={deferred} />`.
- [ ] **Step 5:** Run the folder's tests — PASS. Run `npm run lint` — clean.
- [ ] **Step 6: Commit** `feat(markdown-preview): render GFM preview with image placeholders and code copy`.

---

### Task 3: Copy HTML, dist checks, browser check

**Files:**
- Create: `src/tools/markdown-preview/previewHtml.ts`, `src/tools/markdown-preview/previewHtml.test.ts`
- Modify: `src/tools/markdown-preview/Tool.tsx`, `src/tools/markdown-preview/Tool.test.tsx`, possibly `scripts/check-dist.mjs`

**Interfaces:**
- Consumes: `Preview` root ref and `data-preview-chrome` (Task 2).
- Produces: `previewHtml(root: Element | null): string` — `''` for null; otherwise the root's `innerHTML` after removing every `[data-preview-chrome]` element from a `cloneNode(true)` copy (the live DOM is never mutated).

- [ ] **Step 1: Write failing tests.**
  - `previewHtml.test.ts`: build a `div` with `<p>hi</p><div><div data-preview-chrome><span>ts</span><button>Copy</button></div><pre><code class="language-ts">x</code></pre></div>` → result equals `'<p>hi</p><div><pre><code class="language-ts">x</code></pre></div>'`; the source div still contains the button afterwards; `previewHtml(null)` is `''`.
  - `Tool.test.tsx` `copies the rendered HTML`: paste `# Hi`, click `Copy HTML` → clipboard equals `'<h1>Hi</h1>'` (adjust only if your heading component adds attributes — then assert `toContain('>Hi</h1>')` and no `button`); then clear and paste `**b**` → Copy HTML yields `<p><strong>b</strong></p>`. With empty input the `Copy HTML` button is disabled.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3: Implement.** `previewHtml.ts` as specified. In `Tool.tsx`: `ref` on `Preview`, `const [html, setHtml] = useState('')`, `useLayoutEffect(() => setHtml(previewHtml(ref.current)), [deferred])`; `<CopyButton value={html} label="Copy HTML" />` in the Preview header.
- [ ] **Step 4:** Run the folder's tests — PASS.
- [ ] **Step 5: Run `npm run verify`.** If `check-dist` reports URLs from react-markdown/remark/micromark (docs links in messages), add each prefix to `URL_ALLOWLIST` with a comment such as `// react-markdown/unified: docs link in an error message, never fetched`. Re-run until green. Confirm the tool's code is in its own `assets/Tool-*.js` chunk (check-dist passes) and `react-markdown` is not in the entry chunk (`grep -L remarkGfm` / `grep -c "react-markdown" dist/assets/index-*.js` → 0).
- [ ] **Step 6: Browser check.** `npm run build && npm run preview`; open the tool, paste a sample LLM answer (headings, list, table, task list, code block, remote image, long URL). In DevTools Network, confirm no request appears for the remote image. Check both themes for readable contrast; if any new text/background token pair was introduced, add it to `PAIRS` in `src/app/tokens.test.ts`.
- [ ] **Step 7: Commit** `feat(markdown-preview): copy rendered HTML` (plus `chore(check-dist): allowlist inert markdown lib URLs` as a separate commit if needed).
