import type { ReactNode } from 'react'
import type { AppModel } from '../lib/core/app-model'

export function LoadingOverlay({ model }: { model: AppModel }) {
  const datasetStatus = model.dataset.status.value
  const status = datasetStatus === 'ready' ? model.terrain.status.value : datasetStatus
  const error = datasetStatus === 'error' ? model.dataset.error.value : model.terrain.error.value
  if (status === 'ready') return null

  return (
    <OverlayRoot>
      {status === 'error' ? (
        <FailureRoot>
          <FailureMessage />
          {error && <FailureDetail text={error} />}
          <Retry onClick={() => model.load()} />
        </FailureRoot>
      ) : (
        <LoadingRoot>
          <Spinner />
          <LoadingLabel progress={model.terrain.progress.value} />
        </LoadingRoot>
      )}
    </OverlayRoot>
  )
}

// --- components ---

function OverlayRoot({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="fixed inset-0 z-(--z-overlay) grid place-items-center bg-bg px-4 text-md text-muted"
    >
      {children}
    </div>
  )
}

function LoadingRoot({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-2.5">{children}</div>
}

function Spinner() {
  return (
    <span
      aria-hidden
      className="size-4 animate-spin rounded-full border-2 border-t-accent [animation-duration:0.9s] motion-reduce:[animation-duration:2.5s]"
    />
  )
}

function LoadingLabel({ progress }: { progress: number }) {
  const percent = Math.round(progress * 100)
  return <span>標高タイルを読み込み中…（{percent}%）</span>
}

function FailureRoot({ children }: { children: ReactNode }) {
  return (
    <div className="grid w-full max-w-105 justify-items-center gap-2.5 text-center">{children}</div>
  )
}

function FailureMessage() {
  return <p>標高データを読み込めませんでした</p>
}

function FailureDetail({ text }: { text: string }) {
  return <code className="wrap-break-word text-sm text-muted">{text}</code>
}

function Retry({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer rounded-sm border bg-transparent px-2 py-1 text-sm text-text tabular-nums hover:border-accent hover:text-accent"
    >
      再試行
    </button>
  )
}
