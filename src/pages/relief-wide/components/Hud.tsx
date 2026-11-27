import type { ReactNode } from 'react';
import type { ReliefModel } from '../relief-model';

export function Hud({ model }: { model: ReliefModel }) {
	const meta = model.meta.value;
	const quality = model.quality.value;
	const vertices = ((quality + 1) ** 2).toLocaleString('ja-JP');

	return (
		<HudRoot>
			<HudTitle />
			{meta ? (
				<>
					<div>{meta.sources?.[0] ?? '標高データ'}{meta.zoom ? ` (z${meta.zoom})` : ''}</div>
					<div>
						{meta.lon0}–{meta.lon1}°E / {meta.lat0}–{meta.lat1}°N
					</div>
					<div>
						最高 <b className="font-semibold text-text">{meta.max.toLocaleString('ja-JP')} m</b>
						{' / '}
						最低 <b className="font-semibold text-text">{meta.min.toLocaleString('ja-JP')} m</b>
					</div>
					<div>
						{meta.W}² grid / 陸 {((meta.landRatio ?? 0) * 100).toFixed(1)}%
					</div>
					<div>
						頂点 <b className="font-semibold text-text">{vertices}</b>（{quality} grid）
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
	return <div className="font-bold text-text-strong">Relief (Japan)</div>;
}
