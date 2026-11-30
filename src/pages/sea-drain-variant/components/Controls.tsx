import type { ComponentProps, ReactNode } from 'react'

export function SectionTitle({ children }: { children: ReactNode }) {
  return <span className="text-sm font-bold tracking-widest text-accent uppercase">{children}</span>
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
