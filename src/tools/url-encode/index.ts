import { Link } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'url-encode',
  name: 'URL Encode/Decode',
  description: 'Percent-encode text for a URL or decode it back.',
  category: 'encoding',
  keywords: ['url', 'uri', 'percent', 'encode', 'decode', 'query', 'escape'],
  icon: Link,
  component: () => import('./Tool'),
}

export default tool
