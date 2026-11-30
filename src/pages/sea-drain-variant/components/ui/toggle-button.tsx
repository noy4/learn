import type { ComponentProps } from 'react'
import { cn } from 'cn'

export function ToggleButton({
  active,
  className,
  ...props
}: ComponentProps<'button'> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border px-2 py-1 text-sm disabled:cursor-default disabled:opacity-45',
        active
          ? 'border-accent bg-accent text-on-accent'
          : 'bg-transparent text-text hover:border-accent hover:text-accent',
        className,
      )}
      {...props}
    />
  )
}
