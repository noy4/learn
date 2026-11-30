import type { ComponentProps, ReactNode } from 'react'
import { cn } from 'cn'
import IconImage from '~icons/lucide/image'
import IconMountain from '~icons/lucide/mountain'
import type { AppModel } from '../lib/core/app-model'
import { SectionTitle } from './Controls'

export function SourcePanel({ model }: { model: AppModel }) {
  const imageryNote =
    model.imagery.status.value === 'loading'
      ? '読み込み中…'
      : model.imagery.status.value === 'error'
        ? '失敗'
        : null

  return (
    <SourceRoot>
      <div className="flex items-center justify-between gap-2.5">
        <SectionTitle>Source</SectionTitle>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2.5 border-b pb-1.5 text-sm text-muted">
        <span className="flex items-center gap-1.5">
          <IconMountain className="size-3.5" />
          地形
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {model.terrain.sources.value.map((source) => (
          <SourceButton
            key={source.id}
            active={source.id === model.terrain.selectedId.value}
            onClick={() => model.terrain.setSource(source.id)}
            disabled={model.terrain.status.value !== 'ready'}
          >
            {source.label}
          </SourceButton>
        ))}
      </div>

      {model.imagery.sources.value.length > 0 && (
        <>
          <div className="mt-2.5 flex items-center justify-between gap-2.5 border-b pb-1.5 text-sm text-muted">
            <span className="flex items-center gap-1.5">
              <IconImage className="size-3.5" />
              画像
            </span>
            {imageryNote && <span>{imageryNote}</span>}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <SourceButton
              active={model.imagery.selectedId.value === ''}
              onClick={() => model.imagery.select('')}
            >
              なし
            </SourceButton>
            {model.imagery.sources.value.map((source) => (
              <SourceButton
                key={source.id}
                active={source.id === model.imagery.selectedId.value}
                onClick={() => model.imagery.select(source.id)}
                title={source.label}
              >
                {source.label}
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
    <div className="pointer-events-auto max-w-90 rounded-lg border bg-bg-2-glass px-4 py-3.5 backdrop-blur-bg">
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
