import type { ReactNode } from 'react'
import { cn } from 'cn'
import { Sidebar, SidebarInset, SidebarProvider, SidebarTrigger } from './components/ui/sidebar'
import { useModel } from '../../lib/use-model'
import { Attribution } from './components/Attribution'
import { CommandPalette } from './components/CommandPalette'
import { Hud } from './components/Hud'
import { LoadingOverlay } from './components/LoadingOverlay'
import { ControlPanel } from './components/ControlPanel'
import { SourcePanel } from './components/SourcePanel'
import { AppModel } from './lib/core/app-model'

export default function App() {
  const model = useModel(() => new AppModel())
  const { sidebar } = model
  const sidebarTriggerOpen = sidebar.enabled.value && !sidebar.open.value

  return (
    <SidebarProvider
      open={sidebar.open.value}
      onOpenChange={sidebar.setOpen}
      side="right"
    >
      <SidebarInset>
        {sidebarTriggerOpen && (
          <SidebarTrigger
            side="right"
            className="z-(--z-hud) max-md:hidden"
          />
        )}
        <canvas
          ref={model.setCanvas}
          className="absolute inset-0 size-full"
          aria-label="実標高データの地形ビュー"
        />
        <Hud model={model} />
        <BottomPanels>
          <ControlPanel model={model} />
          <div className="flex min-w-0 flex-col items-end gap-2 max-md:items-stretch">
            <div
              className="pointer-events-auto flex flex-col items-end gap-2 max-md:w-full max-md:items-stretch"
              ref={model.overlay.slotRefs['bottom-right']}
            />
            <Attribution model={model} />
          </div>
        </BottomPanels>
        <LoadingOverlay model={model} />
        <CommandPalette model={model} />
      </SidebarInset>

      <Sidebar>
        <SidebarTrigger side="right" className="top-1 right-1" />
        <div className="p-4 pt-10" ref={model.sidebarPanel.setSlot}>
          <SourcePanel model={model} />
        </div>
      </Sidebar>
    </SidebarProvider>
  )
}

// --- components ---

function BottomPanels({ children }: { children: ReactNode }) {
  return (
    <div className={cn('pointer-events-none absolute inset-x-4 bottom-4 z-(--z-hud) flex max-h-[calc(100dvh-2rem)] items-end justify-between gap-2 overflow-y-auto max-md:inset-x-2 max-md:bottom-2 max-md:max-h-[calc(100dvh-1rem)] max-md:flex-col max-md:items-stretch')}>
      {children}
    </div>
  )
}
