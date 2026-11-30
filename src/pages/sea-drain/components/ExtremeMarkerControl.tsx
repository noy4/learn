import IconMapPin from '~icons/lucide/map-pin'
import type { ExtremeMarkerPlugin } from '../lib/core/extreme-marker-plugin'
import { ToggleButton } from './ui/toggle-button'

export function ExtremeMarkerControl({ plugin }: { plugin: ExtremeMarkerPlugin }) {
  const active = plugin.visible.value

  return (
    <ToggleButton active={active} onClick={() => plugin.toggle()}>
      <IconMapPin className="size-3.5" />
      マーカー表示
    </ToggleButton>
  )
}
