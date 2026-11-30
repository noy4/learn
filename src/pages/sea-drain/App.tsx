import type { ReactNode } from 'react'
import { useModel } from '../../lib/use-model'
import { Attribution } from './components/Attribution'
import { Hud } from './components/Hud'
import { LoadingOverlay } from './components/LoadingOverlay'
import { ControlPanel } from './components/ControlPanel'
import { SourcePanel } from './components/SourcePanel'
import { AppModel } from './lib/core/app-model'

export default function App() {
  const model = useModel(() => new AppModel())

  return (
    <div className="fixed inset-0">
      <canvas
        ref={model.setCanvas}
        className="absolute inset-0 block size-full"
        aria-label="実標高データの地形ビュー"
      />
      <Hud model={model} />
      <BottomPanels>
        <ControlPanel model={model} />
        <div className="flex min-w-0 flex-col items-end gap-2">
          <SourcePanel model={model} />
          <Attribution model={model} />
        </div>
      </BottomPanels>
      <LoadingOverlay model={model} />
    </div>
  )
}

// --- components ---

function BottomPanels({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-(--z-hud) flex max-h-[calc(100dvh-2rem)] items-end justify-between gap-2 overflow-y-auto max-md:inset-x-2 max-md:bottom-2 max-md:max-h-[calc(100dvh-1rem)] max-md:flex-col">
      {children}
    </div>
  )
}
