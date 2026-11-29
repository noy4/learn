import { signal } from '@preact/signals-react';
import {
	loadTerrainMeta,
	loadTerrainVariant,
	type TerrainFileMeta,
} from './data/bin';

export type TerrainStatus = 'idle' | 'loading' | 'ready' | 'error';

export class TerrainModel {
	readonly selectedId = signal('terrarium');
	readonly manifest = signal<TerrainFileMeta | null>(null);
	readonly grid = signal<Int16Array | null>(null);
	readonly status = signal<TerrainStatus>('idle');
	readonly error = signal<string | null>(null);
	readonly progress = signal(0);

	#manifestFile: TerrainFileMeta | null = null;
	#token = 0;

	setSource(id: string): void {
		this.selectedId.value = id;
	}

	cancel(): void {
		this.#token += 1;
	}

	async load(): Promise<TerrainFileMeta | null> {
		const token = ++this.#token;
		this.status.value = 'loading';
		this.error.value = null;
		this.progress.value = 0;

		try {
			const manifest = this.#manifestFile ?? (await loadTerrainMeta());
			if (token !== this.#token) return null;
			this.#manifestFile = manifest;
			if (this.manifest.peek() !== manifest) this.grid.value = null;
			this.manifest.value = manifest;

			if (!this.selectedId.peek()) {
				this.selectedId.value = manifest.default ?? manifest.variants[0].id;
			}

			const data = await loadTerrainVariant(manifest, this.selectedId.peek(), '/data/', (ratio) => {
				if (token === this.#token) this.progress.value = ratio;
			});
			if (token !== this.#token) return null;

			this.grid.value = data.heights;
			this.status.value = 'ready';
			return manifest;
		} catch (err) {
			if (token !== this.#token) return null;
			this.error.value = err instanceof Error ? err.message : String(err);
			this.status.value = 'error';
			return null;
		}
	}
}
