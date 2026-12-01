import { useModel } from '../../lib/use-model'
import { Hud } from './Hud'
import { ReliefControlPanel } from './ReliefControlPanel'
import { ReliefModel } from './relief-model'

export default function ReliefPlainScene() {
  const model = useModel(() => new ReliefModel())

  return (
    <div className="fixed inset-0">
      <canvas
        ref={model.setCanvas}
        className="absolute inset-0 block size-full"
        aria-label="標高をそのまま表示する地形ビュー"
      />
      <Hud model={model} />
      <ReliefControlPanel model={model} />
    </div>
  )
}
