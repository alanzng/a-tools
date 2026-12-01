import { useMemo, useState } from 'react'
import { Link, Outlet } from 'react-router'
import { Menu, Search } from 'lucide-react'
import type { Registry } from '@/registry/registry'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { CommandPalette } from './CommandPalette'
import { PaletteContext } from './paletteContext'
import { Sidebar } from './Sidebar'

export function AppLayout({ registry }: { registry: Registry }) {
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const palette = useMemo(() => ({ open: paletteOpen, setOpen: setPaletteOpen }), [paletteOpen])
  const closeMenu = () => setMenuOpen(false)

  return (
    <PaletteContext.Provider value={palette}>
      <div className="flex min-h-svh">
        <aside className="sticky top-0 hidden h-svh w-[225px] shrink-0 border-r border-sidebar-border md:block">
          <Sidebar registry={registry} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-10 flex h-12 items-center gap-1 border-b border-sidebar-border bg-sidebar px-2 text-sidebar-foreground md:hidden">
            <Button type="button" variant="ghost" size="icon" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
              <Menu aria-hidden />
            </Button>
            <Link to="/" className="flex-1 rounded-md px-1 font-heading font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              a-tools
            </Link>
            <Button type="button" variant="ghost" size="icon" aria-label="Open search" onClick={() => setPaletteOpen(true)}>
              <Search aria-hidden />
            </Button>
          </header>

          <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
            <div className="mx-auto max-w-6xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-[260px] gap-0 border-sidebar-border bg-sidebar p-0 md:hidden">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <Sidebar registry={registry} onNavigate={closeMenu} />
        </SheetContent>
      </Sheet>

      <CommandPalette registry={registry} />
    </PaletteContext.Provider>
  )
}
