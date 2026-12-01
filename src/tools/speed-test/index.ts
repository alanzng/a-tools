import { Gauge } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'speed-test',
  name: 'Speed Test',
  description: 'Measure your download, upload and latency against Cloudflare.',
  category: 'web',
  keywords: ['speed', 'internet', 'bandwidth', 'download', 'upload', 'latency', 'ping', 'mbps', 'fast'],
  icon: Gauge,
  component: () => import('./Tool'),
}

export default tool
