import {
  createContext,
  useContext,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { cn } from 'cn'
import IconPanelRight from '~icons/lucide/panel-right'

interface SidebarContextValue {
  open: boolean
  setOpen: (open: boolean) => void
  side: 'left' | 'right'
}

const SidebarContext = createContext<SidebarContextValue | null>(null)

export function SidebarProvider({
  open: controlledOpen,
  onOpenChange,
  side = 'right',
  className,
  children,
  defaultOpen = true,
}: ComponentProps<'div'> & {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  side?: 'left' | 'right'
  defaultOpen?: boolean
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const open = controlledOpen ?? uncontrolledOpen
  const setOpen = (nextOpen: boolean) => {
    setUncontrolledOpen(nextOpen)
    onOpenChange?.(nextOpen)
  }

  return (
    <SidebarContext.Provider value={{ open, setOpen, side }}>
      <div className={cn('flex min-h-dvh w-full', className)}>{children}</div>
    </SidebarContext.Provider>
  )
}

export function Sidebar({ className, children, ...props }: ComponentProps<'aside'>) {
  const context = useSidebar()

  return (
    <aside
      aria-hidden={!context.open}
      className={cn(
        'pointer-events-auto relative z-(--z-hud) h-dvh w-80 shrink-0 overflow-hidden transition-[width] duration-200',
        context.side === 'left' && 'order-first',
        !context.open && 'w-0',
        'max-md:hidden',
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          'absolute inset-y-1 inset-x-1 overflow-hidden rounded-md border bg-bg-2-glass backdrop-blur-bg',
        )}
      >
        {children}
      </div>
    </aside>
  )
}

export function SidebarInset({ className, children, ...props }: ComponentProps<'main'>) {
  const context = useSidebar()

  return (
    <main
      className={cn(
        'relative min-w-0 flex-1 transition-[margin] duration-200',
        className,
      )}
      {...props}
    >
      {children}
    </main>
  )
}

export function SidebarTrigger({ className, side, ...props }: ComponentProps<'button'> & {
  side?: 'left' | 'right'
}) {
  const context = useSidebar()

  return (
    <button
      type="button"
      onClick={() => context.setOpen(!context.open)}
      className={cn(
        'pointer-events-auto absolute top-2.5 grid size-8 place-items-center rounded-md text-muted hover:bg-bg-3 hover:text-text',
        (side ?? context.side) === 'right' ? 'right-2.5' : 'left-2.5',
        className,
      )}
      aria-label={context.open ? 'サイドバーを閉じる' : 'サイドバーを開く'}
      {...props}
    >
      <IconPanelRight className="size-4.5" />
    </button>
  )
}

function useSidebar(): SidebarContextValue {
  const context = useContext(SidebarContext)
  if (!context) throw new Error('Sidebar components must be used within SidebarProvider')
  return context
}
