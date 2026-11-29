import type { ReactNode } from 'react';
import type { AppModel } from '../lib/app-model';

export function Hud({ model }: { model: AppModel }) {
	const manifest = model.terrain.manifest.value;
	const variant = manifest?.elevation.items.find((v) => v.id === model.terrain.selectedId.value);

	return (
		<HudRoot>
			<HudTitle />
			{manifest ? (
				<>
					<div>
						{manifest.bounds.lon0}–{manifest.bounds.lon1}°E / {manifest.bounds.lat0}–{manifest.bounds.lat1}°N
					</div>
					<div>
						最高 <b className="font-semibold text-text">{(variant?.max ?? 0).toLocaleString('ja-JP')} m</b>
						{' / '}
						最低 <b className="font-semibold text-text">{(variant?.min ?? 0).toLocaleString('ja-JP')} m</b>
					</div>
				</>
			) : (
				<div>標高データを読み込み中…</div>
			)}
		</HudRoot>
	);
}

// --- components ---

function HudRoot({ children }: { children: ReactNode }) {
	return (
		<div className="pointer-events-none fixed top-4 left-4 z-(--z-hud) rounded-md border bg-bg-2-glass px-3 py-2 text-sm leading-[1.7] text-muted tabular-nums backdrop-blur-bg max-sm:hidden">
			{children}
		</div>
	);
}

function HudTitle() {
	return <div className="font-bold text-text-strong">日本の地形</div>;
}
