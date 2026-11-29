import type { ReactNode } from 'react'
import type { AppModel } from '../lib/app-model'
import { RangeSlider } from './Controls'

export function ControlPanel({ model }: { model: AppModel }) {
  const exaggeration = model.terrain.exaggeration.value
  const imageryOn = model.imagery.selectedId.value !== ''
  const hasImagery = model.imagery.sources.value.length > 0

  return (
    <PanelRoot>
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
      {hasImagery && (
        <div className="mt-2.5 flex justify-end">
          <button
            type="button"
            aria-pressed={imageryOn}
            onClick={() => model.imagery.toggle()}
            className={
              imageryOn
                ? 'cursor-pointer rounded-sm border border-accent bg-accent px-2 py-1 text-sm text-on-accent'
                : 'cursor-pointer rounded-sm border bg-transparent px-2 py-1 text-sm text-text hover:border-accent hover:text-accent'
            }
          >
            写真表示
          </button>
        </div>
      )}
    </PanelRoot>
  )
}

// --- components ---

function PanelRoot({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-auto w-full max-w-90 rounded-lg border bg-bg-2-glass px-4 py-3.5 backdrop-blur-bg max-md:self-start">
      {children}
    </div>
  )
}

function Row({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2.5 text-sm text-muted">{children}</div>
  )
}
