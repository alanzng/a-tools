import { Diff } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'text-diff',
  name: 'Text Diff',
  description: 'Compare two texts side by side, line by line and word by word.',
  category: 'formatting',
  keywords: ['diff', 'compare', 'difference', 'changes', 'json', 'config'],
  icon: Diff,
  component: () => import('./Tool'),
}

export default tool
