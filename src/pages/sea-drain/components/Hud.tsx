import type { ReactNode } from 'react'
import type { AppModel } from '../lib/core/app-model'

export function Hud({ model }: { model: AppModel }) {
  const dataset = model.dataset.dataset.value
  const source = model.terrain.selected.value

  return (
    <HudRoot>
      <HudTitle />
      {dataset ? (
        <>
          <div>
            {dataset.bounds.lon0}–{dataset.bounds.lon1}°E / {dataset.bounds.lat0}–
            {dataset.bounds.lat1}°N
          </div>
          <div>
            最高{' '}
            <b className="font-semibold text-text">
              {(source?.max ?? 0).toLocaleString('ja-JP')} m
            </b>
            {' / '}
            最低{' '}
            <b className="font-semibold text-text">
              {(source?.min ?? 0).toLocaleString('ja-JP')} m
            </b>
          </div>
        </>
      ) : (
        <div>標高データを読み込み中…</div>
      )}
    </HudRoot>
  )
}

// --- components ---

function HudRoot({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute top-4 left-4 z-(--z-hud) rounded-md border bg-bg-2-glass px-3 py-2 text-sm leading-[1.7] text-muted tabular-nums backdrop-blur-bg max-sm:top-2 max-sm:left-2 max-sm:text-xs">
      {children}
    </div>
  )
}

function HudTitle() {
  return <div className="font-bold text-text-strong">日本の水抜いてみた</div>
}
