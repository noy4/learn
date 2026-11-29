import { cn } from 'cn'
import type { ComponentProps } from 'react'
import type { ReliefModel } from '../relief-model'
import { PanelRoot, RangeSlider, Row, SectionTitle } from './ControlPanel'

const QUALITIES = [128, 256, 512] as const

export function ReliefControlPanel({ model }: { model: ReliefModel }) {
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
        max={200}
        step={1}
        value={exaggeration}
        onChange={(event) => model.setExaggeration(Number(event.currentTarget.value))}
        aria-label="高さ誇張"
      />

      <Row sub>
        <span>データ</span>
        <span>{model.variants.value.find((v) => v.id === model.source.value)?.label ?? '—'}</span>
      </Row>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {model.variants.value.map((variant) => (
          <PanelButton
            key={variant.id}
            active={variant.id === model.source.value}
            onClick={() => model.setSource(variant.id)}
            disabled={model.status.value !== 'ready'}
          >
            {variant.label}
          </PanelButton>
        ))}
      </div>

      <Row sub>
        <span>品質</span>
        <span>{quality} grid</span>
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

      {model.imageryVariants.value.length > 0 && (
        <>
          <Row sub>
            <span>画像</span>
            <span>
              {model.imageryStatus.value === 'loading'
                ? '読み込み中…'
                : model.imageryStatus.value === 'error'
                  ? '失敗'
                  : (model.imageryVariants.value.find((v) => v.id === model.imagery.value)?.label ??
                    '単色')}
            </span>
          </Row>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <PanelButton active={model.imagery.value === ''} onClick={() => model.setImagery('')}>
              単色
            </PanelButton>
            {model.imageryVariants.value.map((variant) => (
              <PanelButton
                key={variant.id}
                active={variant.id === model.imagery.value}
                onClick={() => model.setImagery(variant.id)}
              >
                {variant.label}
              </PanelButton>
            ))}
          </div>
        </>
      )}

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
