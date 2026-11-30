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
      <div className="mt-1 grid grid-cols-[1fr_auto] gap-1.5">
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
          onClick={() => plugin.reset()}
          className="cursor-pointer rounded-sm border px-2 py-1.5 text-sm text-muted hover:border-accent hover:text-accent"
        >
          リセット
        </button>
      </div>
    </div>
  )
}
