import { cn } from 'cn'
import type { ComponentProps, ReactNode } from 'react'
import type { ReliefModel } from '../relief-model'
import { RangeSlider, SectionTitle } from './Controls'

const QUALITIES = [128, 256, 512] as const

export function ControlPanel({ model }: { model: ReliefModel }) {
  const exaggeration = model.exaggeration.value
  const quality = model.quality.value

  return (
    <PanelRoot>
      <Row>
        <SectionTitle>Relief</SectionTitle>
        <span className="text-sm text-muted">標高そのまま</span>
      </Row>

      <Row sub>
        <span>高さ誇張</span>
        <span>{exaggeration}×</span>
      </Row>
      <RangeSlider
        min={1}
        max={100}
        step={1}
        value={exaggeration}
        onChange={(event) => model.setExaggeration(Number(event.currentTarget.value))}
        aria-label="高さ誇張"
      />

      <Row sub>
        <span>品質</span>
      </Row>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {QUALITIES.map((value) => (
          <PanelButton
            key={value}
            active={value === quality}
            onClick={() => model.setQuality(value)}
          >
            {value}
          </PanelButton>
        ))}
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-2.5 border-t border-border pt-3">
        <SectionTitle>表示</SectionTitle>
        <PanelButton active={model.smooth.value} onClick={() => model.toggleSmooth()}>
          平滑化
        </PanelButton>
      </div>
    </PanelRoot>
  )
}

// --- components ---

function PanelRoot({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-4 bottom-4 z-(--z-hud) max-w-90 rounded-lg border bg-bg-2-glass px-4 py-3.5 backdrop-blur-bg max-sm:inset-x-2 max-sm:bottom-2">
      {children}
    </div>
  )
}

function Row({ sub = false, children }: { sub?: boolean; children: ReactNode }) {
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

function PanelButton({
  active = false,
  className,
  ...props
}: ComponentProps<'button'> & { active?: boolean }) {
  const tone = active
    ? 'border-accent bg-accent text-on-accent'
    : 'bg-transparent text-text enabled:hover:border-accent enabled:hover:text-accent'

  return (
    <button
      {...props}
      type="button"
      className={cn(
        'cursor-pointer rounded-sm border px-2 py-1 text-sm tabular-nums disabled:cursor-default disabled:opacity-45',
        tone,
        className,
      )}
    />
  )
}
