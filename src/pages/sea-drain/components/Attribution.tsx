import type { AppModel } from '../lib/app-model';

export function Attribution({ model }: { model: AppModel }) {
	const dataset = model.dataset.dataset.value;
	const terrainSource = dataset?.elevation.items.find((item) => item.id === model.terrain.selectedId.value);
	const terrainAttribution = terrainSource?.attribution;
	const imagerySource = model.imagery.selected.value;
	const attributions = [terrainAttribution, imagerySource?.attribution].filter(
		(attribution): attribution is string => Boolean(attribution),
	);

	if (attributions.length === 0) return null;

	return (
		<div
			role="note"
			aria-label="データの出典"
			className="pointer-events-none fixed right-4 bottom-4 z-(--z-hud) max-w-[40vw] rounded-sm border bg-bg-2-glass px-2 py-1 text-xs leading-snug text-muted backdrop-blur-bg max-md:right-2 max-md:bottom-2 max-md:max-w-[55vw]"
		>
			出典: {attributions.join(' / ')}
		</div>
	);
}
