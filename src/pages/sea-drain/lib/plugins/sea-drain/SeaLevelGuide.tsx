import { useState } from 'react'
import IconChevronDown from '~icons/mdi/chevron-down'
import IconNotebookPen from '~icons/lucide/notebook-pen'
import type { SeaDrainPlugin } from './sea-drain-plugin'

const STAGES = [
  { level: -20, title: '瀬戸内海が干上がり始める', description: '平均水深が浅い内海は真っ先に陸の気配を見せます。' },
  { level: -60, title: '宗谷海峡が閉じる', description: '最浅部が約50〜60mのため、北海道とサハリンが地続きに近づきます。' },
  { level: -120, title: '氷期の海岸線', description: '対馬海峡はほぼ閉じ、津軽海峡も浅くなります。黄海・東シナ海の大陸棚が広く陸地化します。' },
  { level: -200, title: '大陸棚の縁が海岸線に', description: '東シナ海はほぼ消え、棚の崖（大陸斜面）が新しい海岸になります。' },
  { level: -1000, title: '日本海が内海・湖化する', description: 'すべての海峡が閉じ、日本海は外海から切り離された巨大な水域として残ります。' },
  { level: -3000, title: '日本海盆が干上がる', description: '深さ約3,000mの日本海の底が見え、大和堆は山脈のように残ります。' },
  { level: -8000, title: '日本海溝の底が見える', description: '東北沖の深い裂け目が、巨大な谷として全貌を現します。' },
] as const

export function SeaLevelGuide({ plugin }: { plugin: SeaDrainPlugin }) {
  const [open, setOpen] = useState(
    () => !window.matchMedia('(max-width: 767px)').matches,
  )
  const seaLevel = plugin.seaLevel.value
  const minSeaLevel = plugin.minSeaLevel.value
  const stages = [
    { level: 0, title: '現在の海面', description: 'いまの海が、島々の輪郭を描きます。' },
    ...STAGES,
    { level: minSeaLevel, title: '最深部', description: '地形の全貌があらわになります。' },
  ]

  return (
    <section className="w-full max-w-96 overflow-hidden rounded-lg border bg-bg-2-glass backdrop-blur-bg max-md:max-w-none">
      <button
        type="button"
        className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <IconNotebookPen className="size-4 shrink-0 text-accent" />
        <span className="min-w-0 flex-1 text-sm font-bold text-text-strong">水を抜くと何が起こる？</span>
        <IconChevronDown className={`size-4 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="max-h-[min(24rem,40dvh)] overflow-y-auto border-t px-2 py-1.5">
          {stages.map((stage) => {
            const unavailable = stage.level < minSeaLevel
            const active = seaLevel === stage.level
            const reached = seaLevel <= stage.level
            return (
              <button
                key={stage.level}
                type="button"
                disabled={unavailable}
                onClick={() => {
                  plugin.animateToSeaLevel(stage.level)
                }}
                className={`group grid w-full cursor-pointer grid-cols-[1.25rem_5rem_1fr] items-stretch gap-2 rounded-md px-1 py-2 text-left hover:bg-bg-3 max-sm:grid-cols-[1rem_5.5rem_1fr] disabled:cursor-not-allowed disabled:opacity-35 ${active ? 'bg-accent/10' : ''} ${reached ? '' : 'opacity-45'}`}
              >
                <span className="relative flex justify-center" aria-hidden="true">
                  <span className={`absolute -inset-y-2 left-1/2 w-1 -translate-x-1/2 ${reached ? 'bg-accent' : 'bg-border'}`} />
                </span>
                <span className="whitespace-nowrap font-mono text-sm font-bold text-accent tabular-nums">
                  {stage.level.toLocaleString('ja-JP')} m
                </span>
                <span>
                  <span className="block text-sm font-bold text-text-strong">{stage.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted">{stage.description}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
