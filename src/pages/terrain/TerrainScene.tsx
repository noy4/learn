import { cn } from 'cn';
import { useModel } from '../../lib/use-model';
import { TerrainModelSimple } from './terrain-model';

const PRESETS = [0, -50, -120, -200, -1000, -3000, -6000, -9800];
const QUALITIES = [64, 96, 128] as const;

const btn = (active: boolean) =>
	cn(
		'cursor-pointer rounded-sm border px-2 py-1 text-sm tabular-nums',
		active
			? 'border-accent bg-accent text-on-accent'
			: 'bg-transparent text-text hover:border-accent hover:text-accent',
	);

export default function TerrainScene() {
	const model = useModel(() => new TerrainModelSimple());

	return (
		<div className="fixed inset-0">
			<canvas
				ref={model.setCanvas}
				className="absolute inset-0 block size-full"
				aria-label="シェーダー無しの地形ビュー"
			/>

			<div className="pointer-events-none fixed top-4 left-4 z-(--z-hud) rounded-md border bg-bg-2-glass px-3 py-2 text-sm leading-[1.7] text-muted tabular-nums backdrop-blur-bg max-sm:hidden">
				<div className="font-bold text-text-strong">Terrain (simple)</div>
				<div>シェーダー無し / 頂点カラー</div>
				<div>
					海面 <b className="font-semibold text-text">{model.seaLevel.value.toLocaleString('ja-JP')} m</b>
				</div>
				<div>
					露出 <b className="font-semibold text-text">{(model.landRatio.value * 100).toFixed(1)}%</b>
				</div>
				<div>
					頂点{' '}
					<b className="font-semibold text-text">
						{((model.quality.value + 1) ** 2).toLocaleString('ja-JP')}
					</b>
					（{model.quality.value} grid）
				</div>
			</div>

			<div className="fixed inset-x-4 bottom-4 z-(--z-hud) max-w-90 rounded-lg border bg-bg-2-glass px-4 py-3.5 backdrop-blur-bg max-sm:inset-x-2 max-sm:bottom-2">
				<div className="flex items-center justify-between gap-2.5">
					<span className="text-sm font-bold tracking-widest text-accent uppercase">Sea Level</span>
					<span className="text-lg font-bold tabular-nums">
						{Math.round(model.seaLevel.value).toLocaleString('ja-JP')} m
					</span>
				</div>
				<input
					type="range"
					min={-10000}
					max={0}
					step={10}
					value={model.seaLevel.value}
					onChange={(e) => model.seek(Number(e.currentTarget.value))}
					aria-label="海面"
					className="mt-2.5 mb-1 w-full accent-accent"
				/>

				<div className="mt-2 flex flex-wrap gap-1.5">
					{PRESETS.map((value) => (
						<button
							key={value}
							type="button"
							className={btn(value === model.seaLevel.value)}
							onClick={() => model.seek(value)}
						>
							{value}
						</button>
					))}
				</div>

				<div className="mt-2.5 flex items-center justify-between gap-2.5 text-sm text-muted">
					<span>高さ誇張</span>
					<span>{model.exaggeration.value}×</span>
				</div>
				<input
					type="range"
					min={1}
					max={50}
					step={1}
					value={model.exaggeration.value}
					onChange={(e) => model.setExaggeration(Number(e.currentTarget.value))}
					aria-label="高さ誇張"
					className="mt-2.5 mb-1 w-full accent-accent"
				/>

				<div className="mt-2.5 flex items-center justify-between gap-2.5 text-sm text-muted">
					<span>品質</span>
					<span>{model.quality.value} grid</span>
				</div>
				<div className="mt-2 flex flex-wrap gap-1.5">
					{QUALITIES.map((value) => (
						<button
							key={value}
							type="button"
							className={btn(value === model.quality.value)}
							onClick={() => model.setQuality(value)}
						>
							{value}
						</button>
					))}
					<button type="button" className={btn(false)} onClick={() => model.resetCamera()}>
						視点リセット
					</button>
				</div>
			</div>
		</div>
	);
}
