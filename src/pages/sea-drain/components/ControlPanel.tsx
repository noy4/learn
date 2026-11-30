import type { ComponentProps, ReactNode } from 'react'
import { cn } from 'cn'
import IconImage from '~icons/lucide/image'
import IconMapPin from '~icons/lucide/map-pin'
import IconPause from '~icons/mdi/pause'
import IconPlay from '~icons/mdi/play'
import type { AppModel } from '../lib/core/app-model'
import { RangeSlider } from './Controls'

export function ControlPanel({ model }: { model: AppModel }) {
  const exaggeration = model.terrain.exaggeration.value
  const seaLevel = model.seaDrain.seaLevel.value
  const minSeaLevel = model.seaDrain.minSeaLevel.value
  const playing = model.seaDrain.playing.value
  const imageryOn = model.imagery.selectedId.value !== ''
  const hasImagery = model.imagery.sources.value.length > 0

  return (
    <PanelRoot>
      <div className="flex items-end justify-between gap-2.5">
        <span className="text-lg font-bold text-accent">海水を抜く</span>
        <span className="text-2xl font-bold text-text-strong tabular-nums">{Math.round(seaLevel)} m</span>
      </div>
      <RangeSlider
        min={minSeaLevel}
        max={0}
        value={seaLevel}
        onChange={(event) => model.seaDrain.setSeaLevel(Number(event.currentTarget.value))}
        aria-label="海面水位"
        className="mt-1 w-full accent-accent"
      />
      <div className="mt-1 grid grid-cols-[1fr_auto] gap-1.5">
        <button
          type="button"
          onClick={() => model.seaDrain.togglePlayback()}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-accent bg-accent px-2 py-1.5 text-sm text-on-accent"
        >
          {playing ? <IconPause className="size-4" /> : <IconPlay className="size-4" />}
          {playing ? '排水停止' : '排水開始'}
        </button>
        <button
          type="button"
          onClick={() => model.seaDrain.reset()}
          className="cursor-pointer rounded-sm border px-2 py-1.5 text-sm text-muted hover:border-accent hover:text-accent"
        >
          リセット
        </button>
      </div>

      <div className="mt-2.5 border-t pt-2.5">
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
      </div>
      <div className="mt-2.5 flex gap-2">
        {hasImagery && (
          <ToggleButton
            active={imageryOn}
            onClick={() => model.imagery.toggle()}
          >
            <IconImage className="size-3.5" />
            写真表示
          </ToggleButton>
        )}
        <ToggleButton
          active={model.extremeMarkers.visible.value}
          onClick={() => model.extremeMarkers.toggle()}
        >
          <IconMapPin className="size-3.5" />
          マーカー表示
        </ToggleButton>
      </div>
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

function ToggleButton({
  active,
  className,
  ...props
}: ComponentProps<'button'> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'flex cursor-pointer items-center gap-1.5 rounded-sm border px-2 py-1 text-sm',
        active
          ? 'border-accent bg-accent text-on-accent'
          : 'bg-transparent text-text hover:border-accent hover:text-accent',
        className,
      )}
      {...props}
    />
  )
}
