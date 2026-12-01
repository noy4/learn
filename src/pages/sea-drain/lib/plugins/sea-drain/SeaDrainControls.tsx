import IconFirst from '~icons/lucide/skip-back'
import IconLast from '~icons/lucide/skip-forward'
import IconPause from '~icons/mdi/pause'
import IconPlay from '~icons/mdi/play'
import { RangeSlider } from '../../../components/Controls'
import type { SeaDrainPlugin } from './sea-drain-plugin'

export function SeaDrainControls({ plugin }: { plugin: SeaDrainPlugin }) {
  const seaLevel = plugin.seaLevel.value
  const minSeaLevel = plugin.minSeaLevel.value
  const playing = plugin.playing.value

  return (
    <div>
      <div className="flex items-end justify-between gap-2.5">
        <span className="text-lg font-bold text-accent">海水を抜く</span>
        <span className="text-2xl font-bold text-text-strong tabular-nums">{Math.round(seaLevel)} m</span>
      </div>
      <RangeSlider
        min={minSeaLevel}
        max={0}
        value={seaLevel}
        onChange={(event) => plugin.setSeaLevel(Number(event.currentTarget.value))}
        aria-label="海面水位"
        className="mt-1 w-full accent-accent"
      />
      <div className="mt-1 grid grid-cols-[auto_1fr_auto] gap-1.5">
        <button
          type="button"
          onClick={() => plugin.animateToSeaLevel(0)}
          aria-label="現在の海面へ戻す"
          title="現在の海面へ戻す"
          className="flex cursor-pointer items-center justify-center rounded-sm px-2 py-1.5 text-muted hover:bg-bg-3 hover:text-text-strong"
        >
          <IconFirst className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => plugin.togglePlayback()}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-accent bg-accent px-2 py-1.5 text-sm text-on-accent"
        >
          {playing ? <IconPause className="size-4" /> : <IconPlay className="size-4" />}
          {playing ? '排水停止' : '排水開始'}
        </button>
        <button
          type="button"
          onClick={() => plugin.animateToSeaLevel(minSeaLevel)}
          aria-label="最深部へ移動"
          title="最深部へ移動"
          className="flex cursor-pointer items-center justify-center rounded-sm px-2 py-1.5 text-muted hover:bg-bg-3 hover:text-text-strong"
        >
          <IconLast className="size-4" />
        </button>
      </div>
    </div>
  )
}
