# Markdown preview

**Status:** approved 2026-12-02. Small change (one new tool folder, two new dependencies).

## Intent

The user reads Markdown produced by LLMs and wants to see it rendered instead of reading raw `**`, `#` and
backticks. Paste Markdown on the left, read the rendered preview on the right.

## Goals

- New tool `markdown-preview`, category `formatting`. Input on the left, rendered preview on the right (`Panels`).
- GitHub-flavoured Markdown: tables, task lists, strikethrough, fenced code, autolinks.
- Live preview as you type; empty input gives an empty preview.
- Copy button on every fenced code block (copies the code exactly, no language label).
- "Copy HTML" for the whole rendered preview.

## Non-goals

- Math (`$…$`, `$$…$$`): shown as plain text. Ruled out by the user; KaTeX would need bundled web fonts.
- Syntax highlighting in code blocks (a later addition if missed).
- Rendering raw HTML embedded in the Markdown.
- Mermaid or other diagrams, footnote extras, front-matter.
- Markdown editing aids (toolbar, formatting shortcuts), file open/save.

## Anti-goals

- **Any network request caused by the input.** No remote image, iframe, stylesheet or font may be fetched, ever.
  Links fetch only when the user clicks them.
- Any edit outside `src/tools/markdown-preview/` (apart from `package.json` / lockfile and a `check-dist`
  allowlist entry if strictly needed, see below).
- Persisting or logging the input.

## Approaches

- **A. `react-markdown` + `remark-gfm`** (picked). Renders straight to React elements; no HTML string is injected,
  raw HTML is ignored by default, so no sanitizer is needed. Custom `img` and `code`/`pre` components make the
  image placeholder and code copy buttons natural. Largest dependency tree (~45 kB gz), loaded only with the tool.
- **B. `marked` + DOMPurify.** Smallest (~30 kB), but output is an injected HTML string; the no-fetch guarantee
  depends on a sanitizer hook catching every fetch path (`src`, `srcset`, `<picture>`, SVG `<image>`, inline
  `style` `url()`), which `check-dist` cannot verify. Copy buttons must be bolted onto injected HTML.
- **C. `markdown-it` + DOMPurify.** Same shape and risk as B, about 3× its size.

A was picked because "nothing is fetched" holds by construction rather than by an exhaustive blocklist.

## Design

```
┌ Markdown ───────────────────┐ ┌ Preview ──────────────── [Copy HTML] ┐
│ # Result                    │ │ Result                               │
│ Here is the code:           │ │ Here is the code:                    │
│ ```ts                       │ │ ┌ ts ──────────────────── [Copy] ┐   │
│ const a = 1                 │ │ │ const a = 1                    │   │
│ ```                         │ │ └────────────────────────────────┘   │
│ ![chart](https://x.io/c.png)│ │ [image: chart — https://x.io/c.png]  │
└─────────────────────────────┘ └──────────────────────────────────────┘
```

- **Dependencies:** `react-markdown`, `remark-gfm` as runtime deps, imported only from this tool's `Tool.tsx`
  (or a file it imports), so they land in the tool's lazy chunk.
- **`logic.ts` (pure):** `classifyImage(src: string | undefined)` returns `{ kind: 'inline', src }` only for
  `data:image/…` URLs (excluding `data:image/svg+xml`, which can reference external resources), and
  `{ kind: 'blocked', url }` for everything else: absolute, protocol-relative, relative and empty URLs alike.
  Relative URLs would hit the app's own host, which is still a request.
- **Images:** the custom `img` component renders a real `<img>` only for `inline`; otherwise a small inline box
  `[image: <alt> — <url>]` (muted, monospace, wraps with `overflow-wrap: anywhere`). The URL is text, not a link.
- **Links:** `target="_blank" rel="noopener noreferrer"`. Unsafe schemes (`javascript:` etc.) are stripped by
  react-markdown's default URL transform; keep it.
- **Raw HTML:** react-markdown's default (not rendered). Do not add `rehype-raw`.
- **Code blocks:** custom renderer shows the language (if any) as a label and a kit `CopyButton` with the code text,
  trailing newline trimmed. Inline code stays inline, with no button. Code stays monospace and does not wrap
  (scrolls horizontally inside the block).
- **Copy HTML:** copies the preview container's `innerHTML` (the rendered output, including image placeholders as
  rendered; copy-button markup should be excluded, builder's choice how).
- **Prose styling:** the preview pane alone uses the system UI sans-serif stack (no web font) for prose, a
  readable line height and heading scale; code is monospace; links use the accent. A deliberate, scoped exception
  to the all-monospace look. Colours from tokens only; no `@tailwindcss/typography` plugin. Must work in both
  themes; any new text/background pair goes into `src/app/tokens.test.ts`.
- **Large input:** render from `useDeferredValue(input)`, as the JSON formatter does.
- **Descriptor:** name "Markdown Preview", icon `FileText` (lucide), keywords such as `markdown`, `md`, `preview`,
  `render`, `gfm`, `llm`, `readme`.
- No error state: Markdown parsing never fails.

## Tests

- `logic.test.ts`: `data:image/png` inline; `data:image/svg+xml`, `https:`, `http:`, `//host`, relative path,
  empty and undefined all blocked; non-ASCII URL preserved in the result.
- `Tool.test.tsx`: typing a heading renders a heading; a GFM table renders a `<table>`; a remote image renders
  the placeholder and **no `<img>` element**; raw `<script>`/`<img>` HTML is not rendered as elements; a code
  block's Copy puts exactly the code on the clipboard; a link has `target="_blank"` and `rel` set; empty input
  gives an empty preview.

## Left to the builder

- Exact prose CSS (where it lives, sizes, spacing), within the token and theme rules.
- How Copy HTML excludes the code-block button markup.
- `check-dist` may flag URL strings shipped inside the new packages (documentation links in error messages). If
  so, allowlist each one with a comment saying it is an inert string never fetched, per AGENTS.md.
