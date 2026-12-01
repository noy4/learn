import type { ReactNode } from 'react'
import IconImage from '~icons/lucide/image'
import type { AppModel } from '../lib/core/app-model'
import { RangeSlider } from './Controls'
import { ToggleButton } from './ui/toggle-button'

export function ControlPanel({ model }: { model: AppModel }) {
  const exaggeration = model.terrain.exaggeration.value
  const imageryOn = model.imagery.selectedId.value !== ''
  const hasImagery = model.imagery.sources.value.length > 0

  return (
    <PanelRoot>
      <div ref={model.controlPanel.slotRefs.primary} />

      <div className="mt-2.5 border-t pt-2.5 max-sm:hidden">
        <Row>
          <span>高さ誇張</span>
          <span>{exaggeration}×</span>
        </Row>
        <RangeSlider
          min={1}
          max={100}
          step={1}
          value={exaggeration}
          onChange={(event) => model.terrain.setExaggeration(Number(event.currentTarget.value))}
          aria-label="高さ誇張"
        />
      </div>
      <div className="mt-2.5 flex gap-2 max-sm:hidden">
        {hasImagery && (
          <ToggleButton
            active={imageryOn}
            onClick={() => model.imagery.toggle()}
          >
            <IconImage className="size-3.5" />
            写真表示
          </ToggleButton>
        )}
        <div ref={model.controlPanel.slotRefs.toggles} />
      </div>
    </PanelRoot>
  )
}

// --- components ---

function PanelRoot({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-auto w-full max-w-90 rounded-lg border bg-bg-2-glass px-4 py-3.5 backdrop-blur-bg max-md:max-w-none max-md:self-stretch">
      {children}
    </div>
  )
}

function Row({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2.5 text-sm text-muted">{children}</div>
  )
}
