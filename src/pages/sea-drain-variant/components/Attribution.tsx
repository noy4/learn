import type { AppModel } from '../lib/core/app-model'

export function Attribution({ model }: { model: AppModel }) {
  const attributions = model.attributions.value

  if (attributions.length === 0) return null

  return (
    <div
      role="note"
      aria-label="データの出典"
      className="pointer-events-auto max-w-[40vw] rounded-sm border bg-bg-2-glass px-2 py-1 text-xs leading-snug text-muted backdrop-blur-bg max-md:max-w-[55vw]"
    >
      出典: {attributions.join(' / ')}
    </div>
  )
}
