import { useEffect } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { usePalette } from './paletteContext'

export function NotFoundPage() {
  const { setOpen } = usePalette()

  useEffect(() => {
    document.title = 'Tool not found · a-tools'
  }, [])

  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="font-heading text-xl font-semibold">Tool not found</h1>
      <p className="text-sm text-muted-foreground">There is no tool at this address. It may have been renamed or removed.</p>
      <Button type="button" onClick={() => setOpen(true)}>
        <Search aria-hidden />
        Search tools
      </Button>
    </div>
  )
}
