import { Binary } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'base64',
  name: 'Base64',
  description: 'Encode text to Base64 or decode it back.',
  category: 'encoding',
  keywords: ['base64', 'b64', 'encode', 'decode', 'base64url'],
  icon: Binary,
  component: () => import('./Tool'),
}

export default tool
