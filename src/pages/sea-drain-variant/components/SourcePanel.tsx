import type { ReactNode } from 'react'
import { cn } from 'cn'
import IconImage from '~icons/lucide/image'
import IconMountain from '~icons/lucide/mountain'
import type { AppModel } from '../lib/core/app-model'
import { SectionTitle } from './Controls'
import { ToggleButton } from './ui/toggle-button'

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
          <ToggleButton
            key={source.id}
            active={source.id === model.terrain.selectedId.value}
            onClick={() => model.terrain.setSource(source.id)}
            disabled={model.terrain.status.value !== 'ready'}
          >
            {source.label}
          </ToggleButton>
        ))}
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2.5 border-b pb-1.5 text-sm text-muted">
        <span>形状</span>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <ToggleButton
          active={model.terrain.shape.value === 'surface'}
          onClick={() => model.terrain.setShape('surface')}
        >
          Surface
        </ToggleButton>
        <ToggleButton
          active={model.terrain.shape.value === 'solid'}
          onClick={() => model.terrain.setShape('solid')}
        >
          Solid
        </ToggleButton>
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
            <ToggleButton
              active={model.imagery.selectedId.value === ''}
              onClick={() => model.imagery.select('')}
            >
              なし
            </ToggleButton>
            {model.imagery.sources.value.map((source) => (
              <ToggleButton
                key={source.id}
                active={source.id === model.imagery.selectedId.value}
                onClick={() => model.imagery.select(source.id)}
                title={source.label}
              >
                {source.label}
              </ToggleButton>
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
    <div className="pointer-events-auto">
      {children}
    </div>
  )
}
