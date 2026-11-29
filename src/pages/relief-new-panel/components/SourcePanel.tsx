import type { ComponentProps, ReactNode } from 'react'
import { cn } from 'cn'
import IconImage from '~icons/lucide/image'
import IconMountain from '~icons/lucide/mountain'
import type { ReliefModel } from '../relief-model'
import { SectionTitle } from './Controls'

export function SourcePanel({ model }: { model: ReliefModel }) {
  const imageryNote =
    model.imageryStatus.value === 'loading'
      ? '読み込み中…'
      : model.imageryStatus.value === 'error'
        ? '失敗'
        : null

  return (
    <SourceRoot>
      <div className="flex items-center justify-between gap-2.5">
        <SectionTitle>Source</SectionTitle>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2.5 text-sm text-muted">
        <span className="flex items-center gap-1.5">
          <IconMountain className="size-3.5" />
          地形
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {model.variants.value.map((variant) => (
          <SourceButton
            key={variant.id}
            active={variant.id === model.source.value}
            onClick={() => model.setSource(variant.id)}
            disabled={model.status.value !== 'ready'}
          >
            {variant.label}
          </SourceButton>
        ))}
      </div>

      {model.imageryVariants.value.length > 0 && (
        <>
          <div className="mt-2.5 flex items-center justify-between gap-2.5 text-sm text-muted">
            <span className="flex items-center gap-1.5">
              <IconImage className="size-3.5" />
              画像
            </span>
            {imageryNote && <span>{imageryNote}</span>}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <SourceButton active={model.imagery.value === ''} onClick={() => model.setImagery('')}>
              なし
            </SourceButton>
            {model.imageryVariants.value.map((variant) => (
              <SourceButton
                key={variant.id}
                active={variant.id === model.imagery.value}
                onClick={() => model.setImagery(variant.id)}
                title={variant.zoom ? `${variant.label} (z${variant.zoom})` : variant.label}
              >
                {variant.label}
              </SourceButton>
            ))}
          </div>
        </>
      )}
    </SourceRoot>
  )
}

// --- components ---

function SourceRoot({ children }: { children: ReactNode }) {
  return (
    <div className="fixed right-4 bottom-4 z-(--z-hud) max-w-90 rounded-lg border bg-bg-2-glass px-4 py-3.5 backdrop-blur-bg max-sm:right-2 max-sm:bottom-2">
      {children}
    </div>
  )
}

function SourceButton({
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
