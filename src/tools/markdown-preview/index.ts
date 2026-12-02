import { FileText } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'markdown-preview',
  name: 'Markdown Preview',
  description: 'Render Markdown (GFM) as a live preview.',
  category: 'formatting',
  keywords: ['markdown', 'md', 'preview', 'render', 'gfm', 'llm', 'readme'],
  icon: FileText,
  component: () => import('./Tool'),
}

export default tool
