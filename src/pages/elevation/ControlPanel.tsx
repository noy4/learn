import type { ComponentProps, ReactNode } from 'react'

export function PanelRoot({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-4 bottom-4 z-(--z-hud) max-w-90 rounded-lg border bg-bg-2-glass px-4 py-3.5 backdrop-blur-bg max-sm:inset-x-2 max-sm:bottom-2">
      {children}
    </div>
  )
}

export function Row({ sub = false, children }: { sub?: boolean; children: ReactNode }) {
  return (
    <div
      className={
        sub
          ? 'mt-2.5 flex items-center justify-between gap-2.5 text-sm text-muted'
          : 'flex items-center justify-between gap-2.5'
      }
    >
      {children}
    </div>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <span className="text-sm font-bold tracking-widest text-accent uppercase">{children}</span>
}

export function Value({ children }: { children: ReactNode }) {
  return <span className="text-lg font-bold tabular-nums">{children}</span>
}

export function RangeSlider(props: ComponentProps<'input'>) {
  return (
    <input
      {...props}
      type="range"
      className="mt-2.5 mb-1 w-full accent-accent disabled:cursor-default disabled:opacity-45"
    />
  )
}
