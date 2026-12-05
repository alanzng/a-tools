import { Clock } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'unix-timestamp',
  name: 'Unix Timestamp Converter',
  description: 'Convert between Unix timestamps and dates.',
  category: 'converters',
  keywords: ['unix', 'timestamp', 'epoch', 'date', 'time', 'iso', 'utc', 'go', 'golang', 'rfc3339', 'rfc1123', 'ansic'],
  icon: Clock,
  component: () => import('./Tool'),
}

export default tool
