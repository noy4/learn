import { signal } from '@preact/signals-react';
import { loadTerrainVariant } from './data/bin';
import type { Dataset } from './data/dataset';
import type { Quality } from './terrain-geometry';

export type TerrainStatus = 'idle' | 'loading' | 'ready' | 'error';

export class TerrainModel {
	readonly exaggeration = signal(20);
	readonly quality = signal<Quality>(512);
	readonly smooth = signal(true);

	readonly selectedId = signal('');
	readonly manifest = signal<Dataset | null>(null);
	readonly grid = signal<Int16Array | null>(null);
	readonly status = signal<TerrainStatus>('idle');
	readonly error = signal<string | null>(null);
	readonly progress = signal(0);

	#token = 0;

	setExaggeration(value: number): void {
		this.exaggeration.value = Math.max(1, Math.min(100, Math.round(value)));
	}

	setQuality(value: Quality): void {
		this.quality.value = value;
	}

	toggleSmooth(): void {
		this.smooth.value = !this.smooth.value;
	}

	setSource(id: string): void {
		this.selectedId.value = id;
	}

	cancel(): void {
		this.#token += 1;
	}

	async load(manifest: Dataset): Promise<void> {
		const token = ++this.#token;
		this.status.value = 'loading';
		this.error.value = null;
		this.progress.value = 0;

		try {
			if (this.manifest.peek() !== manifest) this.grid.value = null;
			this.manifest.value = manifest;

			if (!this.selectedId.peek()) {
				this.selectedId.value = manifest.elevation.items[0].id;
			}

			const data = await loadTerrainVariant(manifest, this.selectedId.peek(), '/data/', (ratio) => {
				if (token === this.#token) this.progress.value = ratio;
			});
			if (token !== this.#token) return;

			this.grid.value = data.heights;
			this.status.value = 'ready';
		} catch (err) {
			if (token !== this.#token) return;
			this.error.value = err instanceof Error ? err.message : String(err);
			this.status.value = 'error';
		}
	}
}
