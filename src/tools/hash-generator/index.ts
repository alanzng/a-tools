import { Hash } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'hash-generator',
  name: 'Hash Generator',
  description: 'MD5, SHA-1, SHA-256 and SHA-512 of any text.',
  category: 'crypto',
  keywords: ['hash', 'md5', 'sha', 'sha1', 'sha256', 'sha512', 'digest', 'checksum'],
  icon: Hash,
  component: () => import('./Tool'),
}

export default tool
