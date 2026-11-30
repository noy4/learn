import IconMapPin from '~icons/lucide/map-pin'
import { ToggleButton } from '../../../components/ui/toggle-button'
import type { ExtremeMarkerPlugin } from './extreme-marker-plugin'

export function ExtremeMarkerControl({ plugin }: { plugin: ExtremeMarkerPlugin }) {
  const active = plugin.visible.value

  return (
    <ToggleButton active={active} onClick={() => plugin.toggle()}>
      <IconMapPin className="size-3.5" />
      マーカー表示
    </ToggleButton>
  )
}
