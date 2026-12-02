import { memo, type Ref } from 'react'
import Markdown, { defaultUrlTransform, type Components, type UrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { CopyButton } from '@/kit'
import { classifyImage } from './logic'
import { CHROME_ATTR } from './previewHtml'

/** The parts of a hast node this file reads; avoids importing the transitive `hast` types. */
interface HastNode {
  type: string
  value?: string
  tagName?: string
  properties?: Record<string, unknown>
  children?: HastNode[]
}

const textOf = (node: HastNode | undefined): string =>
  node === undefined ? '' : node.type === 'text' ? (node.value ?? '') : (node.children ?? []).map(textOf).join('')

function CodeBlock({ node }: { node?: HastNode }) {
  const code = node?.children?.find((c) => c.tagName === 'code')
  const classes = code?.properties?.className
  const className = Array.isArray(classes) ? classes.join(' ') : undefined
  const language = className?.split(' ').find((c) => c.startsWith('language-'))?.slice('language-'.length)
  const text = textOf(code ?? node).replace(/\n$/, '')
  return (
    <div className="my-3 overflow-hidden rounded-md border border-border bg-card">
      <div {...{ [CHROME_ATTR]: '' }} className="flex items-center justify-between gap-2 border-b border-border bg-muted px-2 py-0.5">
        <span className="font-mono text-xs text-muted-foreground">{language ?? ''}</span>
        <CopyButton value={text} />
      </div>
      <pre className="overflow-x-auto px-2 py-1.5 font-mono text-xs/5 [overflow-wrap:normal]">
        <code className={className}>{text}</code>
      </pre>
    </div>
  )
}

const components: Components = {
  img: ({ src, alt }) => {
    const image = classifyImage(typeof src === 'string' ? src : undefined)
    if (image.kind === 'inline') return <img src={image.src} alt={alt ?? ''} className="max-w-full" />
    return (
      <span className="inline-block rounded-sm border border-border bg-muted px-1 font-mono text-xs text-muted-foreground">
        [image: {alt || 'no alt'} — {image.url || 'no url'}]
      </span>
    )
  },
  a: ({ node, ...props }) => {
    void node // hast node, not a DOM attribute
    // In-page links (GFM footnotes and their back-references) stay in this tab.
    const external = !props.href?.startsWith('#')
    return (
      <a
        {...props}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="text-primary underline underline-offset-2"
      />
    )
  },
  pre: ({ node }) => <CodeBlock node={node as HastNode | undefined} />,
}

/**
 * react-markdown's default transform drops `data:` URLs along with unsafe schemes. Keep it for
 * everything except image sources that `classifyImage` allows to render inline.
 */
const urlTransform: UrlTransform = (url, key) =>
  key === 'src' && classifyImage(url).kind === 'inline' ? url : defaultUrlTransform(url)

/** Prose look for the preview pane only: system sans text, monospace code, token colours. */
const prose = [
  "min-w-0 font-[system-ui,-apple-system,'Segoe_UI',Roboto,sans-serif] text-sm/6 text-foreground [overflow-wrap:anywhere]",
  '[&>:first-child]:mt-0 [&>:last-child]:mb-0',
  '[&_h1]:mt-5 [&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-semibold',
  '[&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold',
  '[&_h3]:mt-4 [&_h3]:mb-1.5 [&_h3]:text-base [&_h3]:font-semibold',
  '[&_h4]:mt-3 [&_h4]:mb-1 [&_h4]:font-semibold [&_h5]:mt-3 [&_h5]:font-semibold [&_h6]:mt-3 [&_h6]:font-semibold',
  '[&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-0.5',
  '[&_.contains-task-list]:list-none [&_.contains-task-list]:pl-1 [&_.task-list-item_input]:mr-1.5',
  '[&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground',
  '[&_table]:my-3 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:border-collapse',
  '[&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:px-2 [&_th]:py-1 [&_th]:text-left',
  '[&_hr]:my-4 [&_hr]:border-border',
  '[&_:not(pre)>code]:rounded-sm [&_:not(pre)>code]:bg-muted [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.9em]',
].join(' ')

/**
 * Memoized: parsing is the expensive part, and Tool passes a deferred value, so an urgent
 * re-render on each keystroke must skip this subtree for typing to stay responsive.
 */
export const Preview = memo(function Preview({ markdown, ref }: { markdown: string; ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className={prose}>
      <Markdown remarkPlugins={[remarkGfm]} components={components} urlTransform={urlTransform}>
        {markdown}
      </Markdown>
    </div>
  )
})
