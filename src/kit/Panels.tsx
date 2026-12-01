import type { ReactNode } from 'react'

export function Panels({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-2.5 @[720px]:grid-cols-2">{children}</div>
    </div>
  )
}

export function Stack({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-2.5">{children}</div>
}
