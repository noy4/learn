import type { SeaDrainPlugin, WaterStyle } from './sea-drain-plugin'
import { ToggleButton } from '../../../components/ui/toggle-button'

const styles: readonly { id: WaterStyle; label: string }[] = [
  { id: 'surface', label: 'Surface' },
  { id: 'depth', label: 'Depth' },
]

export function WaterStyleControl({ plugin }: { plugin: SeaDrainPlugin }) {
  return (
    <div className="mt-4">
      <div className="border-b pb-1.5 text-sm text-muted">Water</div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        {styles.map((style) => (
          <ToggleButton
            key={style.id}
            active={plugin.waterStyle.value === style.id}
            onClick={() => plugin.setWaterStyle(style.id)}
          >
            {style.label}
          </ToggleButton>
        ))}
      </div>
    </div>
  )
}
