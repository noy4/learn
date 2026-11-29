import type { AppModel } from '../lib/app-model';

export function Attribution({ model }: { model: AppModel }) {
	const manifest = model.terrain.manifest.value;
	const variant = manifest?.elevation.items.find((item) => item.id === model.terrain.selectedId.value);
	const terrainAttribution = variant?.attribution;
	const imageryVariant = model.imagery.selectedId.value
		? model.imagery.variants.value.find((item) => item.id === model.imagery.selectedId.value)
		: undefined;
	const attributions = [terrainAttribution, imageryVariant?.attribution].filter(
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
