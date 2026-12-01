import { Braces } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'json-formatter',
  name: 'JSON Formatter',
  description: 'Format, validate or minify JSON.',
  category: 'formatting',
  keywords: ['json', 'pretty', 'beautify', 'minify', 'validate', 'format'],
  icon: Braces,
  component: () => import('./Tool'),
}

export default tool
