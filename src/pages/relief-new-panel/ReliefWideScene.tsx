import { useModel } from '../../lib/use-model'
import { Hud } from './components/Hud'
import { LoadingOverlay } from './components/LoadingOverlay'
import { ControlPanel } from './components/ControlPanel'
import { SourcePanel } from './components/SourcePanel'
import { ReliefModel } from './relief-model'

export default function ReliefWideScene() {
  const model = useModel(() => new ReliefModel())

  return (
    <div className="fixed inset-0">
      <canvas
        ref={model.setCanvas}
        className="absolute inset-0 block size-full"
        aria-label="実標高データの地形ビュー"
      />
      <Hud model={model} />
      <ControlPanel model={model} />
      <SourcePanel model={model} />
      <LoadingOverlay model={model} />
    </div>
  )
}
