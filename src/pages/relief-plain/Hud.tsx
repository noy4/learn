import type { ReactNode } from 'react'
import type { ReliefModel } from './relief-model'

export function Hud({ model }: { model: ReliefModel }) {
  const quality = model.quality.value
  const vertices = ((quality + 1) ** 2).toLocaleString('ja-JP')

  return (
    <HudRoot>
      <HudTitle />
      <div>乱数標高モデル</div>
      <div>138–142°E / 34–38°N</div>
      <div>
        頂点 <b className="font-semibold text-text">{vertices}</b>（{quality} grid）
      </div>
    </HudRoot>
  )
}

// --- components ---

function HudRoot({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none fixed top-4 left-4 z-(--z-hud) rounded-md border bg-bg-2-glass px-3 py-2 text-sm leading-[1.7] text-muted tabular-nums backdrop-blur-bg max-sm:hidden">
      {children}
    </div>
  )
}

function HudTitle() {
  return <div className="font-bold text-text-strong">Relief (no sea)</div>
}
