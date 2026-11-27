import { useModel } from '../../lib/use-model';
import { PlaneModel } from './plane-model';

export default function PlaneScene() {
  const model = useModel(() => new PlaneModel());

  return (
    <div className="relative h-dvh w-full">
      <canvas ref={model.setCanvas} className="absolute inset-0 block size-full" />

      <label className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-(--border) bg-(--card)/80 px-5 py-3 text-sm shadow-lg backdrop-blur">
        <input
          type="checkbox"
          checked={model.wireframe.value}
          onChange={(e) => model.setWireframe(e.target.checked)}
        />
        wireframe
      </label>
    </div>
  );
}
