import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme, type Theme } from '@/kit'
import { Button } from '@/components/ui/button'

const THEMES: Record<Theme, { label: string; icon: typeof Sun; next: Theme }> = {
  light: { label: 'Light', icon: Sun, next: 'dark' },
  dark: { label: 'Dark', icon: Moon, next: 'system' },
  system: { label: 'System', icon: Monitor, next: 'light' },
}

/** Cycles light → dark → system. */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const { label, icon: Icon, next } = THEMES[theme]
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="w-full justify-start text-sidebar-foreground hover:bg-border/50 dark:hover:bg-border/50"
      title={`Switch to ${THEMES[next].label.toLowerCase()} theme`}
      onClick={() => setTheme(next)}
    >
      <Icon aria-hidden />
      Theme: {label}
    </Button>
  )
}
