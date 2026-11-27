import { useModel } from '../../lib/use-model';
import { PlaneModel } from './plane-model';

export default function PlaneScene() {
  const model = useModel(() => new PlaneModel());

  return (
    <div className="fixed inset-0">
      <canvas
        ref={model.setCanvas}
        className="absolute inset-0 block size-full"
        aria-label="3D plane"
      />
      <div className="absolute bottom-3.5 left-1/2 z-(--z-hud) flex -translate-x-1/2 items-center gap-3 rounded-md border bg-bg-2-glass px-3.5 py-1.5 text-sm text-text backdrop-blur-bg]">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="accent-accent"
            checked={model.wireframe.value}
            onChange={(e) => model.setWireframe(e.target.checked)}
          />
          wireframe
        </label>
      </div>
    </div>
  );
}
