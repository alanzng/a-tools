import { createContext, useContext, type Dispatch, type SetStateAction } from 'react'

export interface PaletteState {
  open: boolean
  setOpen: Dispatch<SetStateAction<boolean>>
}

/** Shared by the sidebar search button, the not-found page and the Cmd/Ctrl+K shortcut. Provided by AppLayout. */
export const PaletteContext = createContext<PaletteState | null>(null)

export function usePalette(): PaletteState {
  const state = useContext(PaletteContext)
  if (!state) throw new Error('usePalette must be used inside AppLayout')
  return state
}
