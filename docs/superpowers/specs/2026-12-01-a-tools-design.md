# a-tools: design

Date: 2026-12-01
Status: approved by the owner on 2026-12-01. No "My call" item was overruled, so all of them are fixed and can be planned against.

Throughout this document, **Decided** marks something the owner chose in conversation. **My call** marks a choice made by the spec author that the owner has not explicitly confirmed and may overrule.

## 1. Intent

a-tools is a personal web toolbox of small developer utilities (decode a JWT, convert Base64, format JSON, and so on), in the style of [it-tools](https://github.com/CorentinTh/it-tools).

The owner could self-host or fork it-tools and chose not to: the point is to build and own it. The owner is the only intended user. The README states the ambition: "Nice tools for developers with great UX."

The owner expects the number of tools to grow a lot over time. The design therefore optimises for one thing above all: **adding tool number 100 must be as cheap as adding tool number 8, and must not make the app slower or more fragile.**

## 2. Goals, non-goals, anti-goals

### Goals

- A catalogue of small tools, each on its own page, with search and navigation that still work with 100+ tools.
- Adding a tool is one self-contained folder. No other file needs editing.
- Everything runs in the browser. Input never leaves the machine.
- Fast to reach a tool: open the app, type a few letters, start pasting.
- Works offline once loaded, and can be installed as an app window (PWA).
- The first version ships seven tools (section 7).

### Non-goals (v1)

- Accounts, sync, sharing, or any backend.
- Search-engine optimisation or public marketing pages.
- Internationalisation. The UI is English only.
- A desktop (Tauri/Electron) build. The structure must not prevent one later.
- Hosting and deployment. v1 produces a static `dist/` folder and runs locally; where to host it is a later decision.
- Mobile-first design. It must be usable on a narrow screen, but desktop is the target.
- File inputs (for example Base64 of a file) and JWT signature verification.

### Anti-goals

These would make the project a failure even if it works:

- Any tool input being sent over the network, logged, or written to storage. People paste tokens and secrets into these tools. Two exceptions, each only on an explicit click: the `ip-lookup` tool sends the address the user enters (or nothing, for My IP) to ipwho.is, and either request reveals the user's own IP to ipwho.is (see `2026-12-01-ip-lookup-design.md`); the `speed-test` tool sends generated test data to and from `https://speed.cloudflare.com`, only after the user clicks Start, which reveals the user's IP to Cloudflare (see `2026-12-01-speed-test-design.md`). Neither sends tool input from any other tool.
- Adding a tool requiring edits in several places, or tools importing from each other.
- Start-up time or bundle size growing with the number of tools.
- A tool crashing the whole app on bad input.

## 3. Constraints

- Static site only: the build output is plain files, with no server-side code.
- No runtime network requests of any kind: no analytics, no CDN fonts or scripts, no remote APIs. All assets are bundled. Two exceptions, both user-triggered: `ip-lookup` makes one request to ipwho.is (see `2026-12-01-ip-lookup-design.md`), and `speed-test` exchanges test data with speed.cloudflare.com (see `2026-12-01-speed-test-design.md`).
- Tool inputs and outputs are never persisted. Only preferences are stored (section 6.5).
- Current evergreen desktop browsers (Chrome, Firefox, Safari, Edge). No legacy support.

## 4. Approaches considered

**A. Single-page app with an auto-discovered tool registry (chosen).**
One Vite + React app. Each tool is a folder exporting a descriptor and a lazy-loaded component. The shell builds the sidebar, search, and routes from the descriptors.
Trade-off: no pre-rendered HTML, so poor SEO. Irrelevant for a personal tool.

**B. Pre-rendered multi-page site (Astro or Next.js static export).**
Each tool is a real HTML page with React only where interactive.
Trade-off: faster first paint and good SEO, but a second framework to maintain, and shared state (favourites, search, theme) becomes awkward across pages. It pays for benefits this project does not need.

**C. Desktop app (Tauri wrapping the React app).**
Native window, global hotkey, fully offline.
Trade-off: Rust toolchain, per-OS builds, and update handling before the first tool exists.

**Decided:** A, plus a PWA layer for offline use and an installable window, plus a generator script for new tools. The owner picked A specifically because it scales best to many tools: per-tool cost stays constant, each tool's code loads only when opened, and tools are isolated from each other. The PWA layer gives most of C's benefit cheaply, and A's code could be wrapped by Tauri later with only small shell changes (such as the router type), none of them in the tools.

## 5. Stack

**Decided:** React, Vite, TypeScript, Tailwind CSS.

**My call:**

- TypeScript in strict mode.
- shadcn/ui for base components (buttons, inputs, dialog, command palette). The components are copied into the repo, so they are owned code and not a runtime dependency on a UI library.
- React Router for routing.
- Vitest and React Testing Library for tests.
- `vite-plugin-pwa` for the service worker and manifest.
- npm as the package manager.
- Use the current stable major version of each at the time of scaffolding.

## 6. Architecture

### 6.1 Layout of the code

```
src/
  app/            shell: layout, sidebar, routes, command palette, theme
  kit/            shared building blocks for tools (section 6.4)
  registry/       tool discovery and lookup
  tools/
    jwt-decoder/
      index.ts        descriptor (small, loaded at start-up)
      Tool.tsx        the tool's UI (lazy-loaded)
      logic.ts        pure functions, no React
      logic.test.ts   unit tests for the logic
      Tool.test.tsx   render smoke test
    base64/
    ...
scripts/
  new-tool.mjs    generator
```

### 6.2 Tool descriptor

Each tool's `index.ts` default-exports a descriptor:

```ts
export interface ToolDescriptor {
  slug: string;            // URL segment and unique id; must equal the folder name
  name: string;            // "JWT Decoder"
  description: string;     // one sentence, shown in lists and search
  category: Category;      // one of a fixed union, see below
  keywords: string[];      // extra search terms: ["token", "bearer", "claims"]
  icon: IconName;          // icon from the bundled icon set
  component: () => Promise<{ default: React.ComponentType }>;  // () => import('./Tool')
}
```

`Category` is a fixed union defined in one place: `encoding`, `formatting`, `generators`, `converters`, `crypto`, `web`. Adding a category is a deliberate edit to that union. (My call.)

### 6.3 Registry and discovery

The registry collects descriptors with `import.meta.glob('../tools/*/index.ts', { eager: true })`. Descriptors are eagerly loaded because they are tiny; `component` is a dynamic import, so each tool's UI and its dependencies form a separate chunk fetched on first open.

The registry exposes: all tools, tools grouped by category, lookup by slug, and a search function over name, description, and keywords.

A registry test asserts that slugs are unique, that each slug matches its folder name, and that every descriptor has all fields filled. This is what keeps "one folder, no other edits" safe.

### 6.4 Shared kit

Tools import only from `kit/` and their own folder. They never import from another tool or from `app/`. An ESLint rule enforces this boundary. (My call.)

The kit provides at least:

- `ToolPage`: the standard page frame with title, description, and favourite toggle, taken from the descriptor.
- Text input and output panels (monospace, resizable, with clear and paste buttons on input).
- `CopyButton` with visible confirmation.
- Inline error display for invalid input.
- Small form controls for options (toggle, select, number).

If a second tool needs something a first tool built privately, it moves into the kit. Nothing is put into the kit speculatively.

### 6.5 Shell behaviour

- **Routes:** `/` is the home page listing tools (favourites first, then by category). `/tools/:slug` renders one tool. An unknown slug shows a not-found page with a search prompt.
- **Routing and base path (my call):** history routing (clean URLs, no `#`). The base path comes from one build-time setting that defaults to `/` and feeds the Vite `base`, the router basename, and the PWA manifest scope and start URL, so hosting under a sub-path later is a one-line change. Deep links rely on the host serving `index.html` for unknown paths; `vite dev` and `vite preview` already do, and the service worker does once installed.
- **Sidebar (decided, see section 9):** tools grouped by category, collapsible, with favourites pinned at the top. Collapsed state per category is remembered.
- **Command palette:** opened with Cmd/Ctrl+K from anywhere. Fuzzy search over name, description, and keywords; Enter opens the tool. This is the primary way to reach a tool. With an empty query it lists recently used tools.
- **Favourites:** toggled from the tool page and from lists; stored in `localStorage`.
- **Recently used (my call):** the last 8 distinct tools opened, most recent first, stored in `localStorage`. Shown in exactly one place: the command palette's empty state, so Cmd/Ctrl+K then Enter returns to the previous tool.
- **Theme:** light, dark, or follow system; stored in `localStorage`. Default is dark (see section 9).
- **Stored data is preferences only:** favourites, recents, theme, sidebar state, and per-tool options that are not content (for example JSON indent size). Tool input and output text is never stored.
- **Loading:** a tool's chunk loads behind a Suspense fallback.
- **Failure isolation:** each tool renders inside its own error boundary. A crash shows an error panel with a reload-tool button; the shell keeps working.

The visual layout and style are in section 9.

### 6.6 How every tool behaves

(My call, as the baseline for "great UX".)

- Output updates live as the user types. There is no "convert" button unless the operation is expensive or generates random output.
- Invalid input never throws to the UI. Logic functions return a result or a typed error, and the tool shows the error inline next to the input, with position information where it exists.
- Empty input shows an empty output, not an error.
- Every output has a copy button.
- The main input is focused when the tool opens.
- Two-way tools (Base64, URL) use one page with an encode/decode switch, not two pages.

### 6.7 PWA

`vite-plugin-pwa` generates a manifest and a service worker that precaches the shell and all tool chunks, so every tool works offline after the first visit. Updates apply automatically on the next load. The app is installable and opens in its own window.

Acceptance for v1 (my call): with the production build served by `npm run preview` on `localhost`, the app can be installed from the browser, and after one visit every tool opens and works with the network disabled, including a direct load of a `/tools/:slug` URL.

### 6.8 Generator

`npm run new-tool <slug>` creates `src/tools/<slug>/` with a descriptor, a `Tool.tsx` using `ToolPage`, an empty `logic.ts`, and both test files. It refuses to overwrite an existing folder and rejects slugs that are not lowercase kebab-case. The generated tool appears in the app immediately, with no other edits.

## 7. Tools in v1

**Decided:** these seven tools. The detailed behaviour of each is **my call**.

| Tool | Category | Behaviour |
|------|----------|-----------|
| JWT Decoder | web | Paste a token. Shows header and payload as formatted JSON and the signature as raw text. Time claims (`exp`, `iat`, `nbf`) are shown as readable dates with an expired / not-yet-valid indicator. Decode only: no signature verification. Malformed tokens say which part failed. |
| Base64 | encoding | Encode and decode text, UTF-8 safe. Option for the URL-safe alphabet. Decode accepts missing padding. |
| URL Encode/Decode | encoding | Encode and decode using component encoding (`encodeURIComponent` semantics). Malformed percent sequences give an inline error. |
| JSON Formatter | formatting | Format with 2 or 4 spaces or tabs, or minify. Invalid JSON shows the parser message and position. |
| Hash Generator | crypto | Text in; MD5, SHA-1, SHA-256, and SHA-512 shown together as hex, each with a copy button. SHA variants use the Web Crypto API; MD5 uses a small bundled library because Web Crypto does not provide it. |
| UUID Generator | generators | Generate 1 to 100 UUIDs, version 4 or version 7, with a regenerate button and copy-all. |
| Unix Timestamp Converter | converters | Timestamp to date and date to timestamp. Detects seconds versus milliseconds by magnitude and says which it assumed. Shows local time, UTC, and ISO 8601. A "now" button fills the current time. |

## 8. Testing

- **Logic:** every `logic.ts` has unit tests covering normal input, empty input, and malformed input. This is where most testing effort goes, because logic is pure and cheap to test.
- **Tool UI:** one smoke test per tool: it renders, and typing a known input produces the known output.
- **Registry:** the invariants in section 6.3.
- **Shell:** command palette search finds a tool by keyword and navigates to it; favourites survive a reload.
- **Generator:** running it produces a tool that passes the registry test.
- `npm test`, `npm run lint`, and `npm run build` must all pass. TypeScript errors fail the build.

## 9. Visual design

The look and layout were settled with mockups. The mockup files are kept locally (not in git) under `.superpowers/brainstorm/`: `layout.html` and `visual-style.html`. The chosen style is option 2 in `visual-style.html` ("Dense terminal"), which is the visual reference for the build.

- **Visual style (decided, changed 2026-12-01): dense terminal.** The owner first chose "soft and colourful" (option 3), and v1 was built in it. After the build the owner switched to option 2. Its defining traits:
  - dark first: a near-black, slightly blue background (about `#0d1117`), a darker sidebar, and thin blue-grey borders;
  - monospace everywhere: UI labels, headings, sidebar and tool input/output all use the system monospace stack;
  - tight spacing and small text (about 12-13px), so more fits on screen;
  - small rounding (about 3px);
  - one green accent (about `#5ad19a` on dark), used for the selected sidebar item (a dark green-tinted fill with green text), primary actions and success states.
- **Follow-up, not v1:** colouring keys in formatted output (JSON, JWT) with the accent. It needs a read-only highlighted output component; v1 shows formatted output as plain monospace text.
- **Default theme (my call):** dark when the person has not chosen one; light and "follow system" stay available from the theme toggle.
- **Light variant (my call):** kept, with the same character: a light grey-white background, dark text, and a darker green accent chosen for contrast. Text and controls must meet WCAG AA contrast in both themes.
- **Category colours (my call):** dropped, since the chosen mockup has no category dots. Categories are shown by their headings only. The per-category colour tokens and dots are removed.

Layout:

- **Layout (decided):** sidebar plus content, the it-tools arrangement. A fixed left sidebar holds the app name, a search field that opens the command palette, favourites, then tools grouped by collapsible category. The tool fills the rest. The owner chose this over a search-first layout with no sidebar and over an icon rail with flyout lists.
- **Home page (my call):** the same sidebar, with a grid of tool cards in the content area, favourites first, then by category.
- **Tool page arrangement (my call):** input and output side by side when the content area is wide enough, stacked when it is not. Tools with several outputs (for example the hash generator) stack their outputs under one input.
- **Narrow screens (my call):** the sidebar collapses behind a menu button.

There is one implementation plan covering the whole of v1 (shell, kit, and all seven tools), written against this look. Nothing is built first and restyled later.

## 10. Left to the builder

- Exact file names inside `app/`, `kit/`, and `registry/`.
- Choice of fuzzy-search implementation, icon set, and MD5 library, as long as each is bundled and small.
- The exact shape of the logic result/error type.
- Chunking and precache configuration details.
- ESLint and formatter configuration beyond the import-boundary rule.
