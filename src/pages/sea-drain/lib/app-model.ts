import { effect, signal } from '@preact/signals-react';
import * as THREE from 'three';
import { loadDataset, type Dataset } from './data/dataset';
import { readImageryVariants } from './data/imagery';
import { buildGeometry, type Quality } from './terrain-geometry';
import { ImageryModel } from './imagery-model';
import { TerrainModel, type TerrainStatus } from './terrain-model';
import { BASE_TERRAIN_COLOR, TextureController } from './texture-controller';
import { Viewer } from './viewer';

export type Status = TerrainStatus;

type TerrainOptions = {
	dataset: Dataset;
	grid: Int16Array;
	quality: Quality;
	smooth: boolean;
	exaggeration: number;
};

type ApplyOptions = Omit<TerrainOptions, 'dataset' | 'grid'> & {
	dataset: Dataset | null;
	grid: Int16Array | null;
};

/**
 * ビルド済みの広域標高グリッドを読み込んで表示するビュー。
 * データセット（GSI / Terrarium / 合成）を切り替えられる。
 * テクスチャ（空中写真など）は dataset.json の `imagery` から選べる。
 */
export class AppModel {
	readonly terrain = new TerrainModel();
	readonly imagery = new ImageryModel();
	readonly dataset = signal<Dataset | null>(null);

	readonly canvas = signal<HTMLCanvasElement | null>(null);

	setCanvas = (el: HTMLCanvasElement | null): void => {
		this.canvas.value = el;
	};

	#built: TerrainOptions | null = null;
	#canvasEl: HTMLCanvasElement | null = null;
	#viewer: Viewer | null = null;
	#texture: TextureController;
	#mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;
	#loadToken = 0;

	constructor() {
		this.#texture = new TextureController({
			onStatus: (status) => {
				this.imagery.status.value = status;
			},
			requestRender: () => this.#viewer?.requestRender(),
		});
	}

	/** データセットを切り替える（同じ id なら何もしない）。 */
	setTerrainSource(id: string): void {
		if (id === this.terrain.selectedId.value) return;
		this.terrain.setSource(id);
		const dataset = this.dataset.peek();
		if (dataset) void this.terrain.load(dataset);
	}

	resetCamera(): void {
		this.#viewer?.resetCamera();
	}

	async load(): Promise<void> {
		const token = ++this.#loadToken;
		this.terrain.status.value = 'loading';
		this.terrain.error.value = null;
		this.terrain.progress.value = 0;
		try {
			const dataset = this.dataset.peek() ?? await loadDataset();
			if (token !== this.#loadToken) return;
			if (this.dataset.peek() !== dataset) this.terrain.grid.value = null;
			this.dataset.value = dataset;
			this.imagery.setVariants(readImageryVariants(dataset));
			await this.terrain.load(dataset);
		} catch (err) {
			if (token !== this.#loadToken) return;
			this.terrain.error.value = err instanceof Error ? err.message : String(err);
			this.terrain.status.value = 'error';
		}
	}

	subscribe(): () => void {
		const dispose = effect(() => {
			const canvas = this.canvas.value;
			const exaggeration = this.terrain.exaggeration.value;
			const quality = this.terrain.quality.value;
			const smooth = this.terrain.smooth.value;
			const dataset = this.dataset.value;
			const grid = this.terrain.grid.value;

			if (canvas !== this.#canvasEl) {
				this.#detach();
				if (canvas) {
					this.#canvasEl = canvas;
					// 日本列島（127–147°E / 26–46°N）が収まる画角。
					this.#viewer = new Viewer(canvas, {
						view: { position: [1.4, 2.2, 3.2], target: [0, 0, 0] },
					});
				}
			}
			this.#apply({ dataset, grid, quality, smooth, exaggeration });
		});

		this.load();

		return () => {
			dispose();
			this.#loadToken++;
			this.terrain.cancel();
			this.#detach();
		};
	}

	#apply({ dataset, grid, quality, smooth, exaggeration }: ApplyOptions): void {
		const stale =
			!this.#mesh ||
			this.#built?.dataset !== dataset ||
			this.#built?.quality !== quality ||
			this.#built.exaggeration !== exaggeration ||
			this.#built.smooth !== smooth ||
			this.#built.grid !== grid;

		if (dataset && grid && this.#viewer && stale) {
			this.#buildMesh({ dataset, grid, quality, smooth, exaggeration });
		}
		this.#syncTexture();
		this.#viewer?.requestRender();
	}

	#buildMesh({ dataset, grid, quality, smooth, exaggeration }: TerrainOptions): void {
		const viewer = this.#viewer;
		if (!viewer) return;

		const geometry = buildGeometry({ dataset, heights: grid, quality, smooth, exaggeration });

		if (this.#mesh) {
			this.#mesh.geometry.dispose();
			this.#mesh.geometry = geometry;
		} else {
			const material = new THREE.MeshStandardMaterial({
				color: BASE_TERRAIN_COLOR,
				roughness: 0.9,
				metalness: 0,
				side: THREE.DoubleSide,
			});
			const mesh = new THREE.Mesh(geometry, material);
			this.#mesh = mesh;
			viewer.scene.add(mesh);
			this.#texture.setMaterial(material);
		}

		this.#built = { dataset, grid, quality, exaggeration, smooth };
	}

	#syncTexture(): void {
		const id = this.imagery.selectedId.value;
		if (id === this.#texture.selectedId) return;
		if (id === '') {
			this.#texture.select('');
			return;
		}

		const variants = this.imagery.variants.value;
		if (variants.length === 0) return;
		this.#texture.select(id, variants.find((variant) => variant.id === id));
	}

	#detach(): void {
		this.#texture.reset();
		if (this.#mesh && this.#viewer) {
			this.#viewer.scene.remove(this.#mesh);
			this.#mesh.geometry.dispose();
			this.#mesh.material.dispose();
			this.#mesh = null;
		}
		this.#built = null;

		this.#viewer?.dispose();
		this.#viewer = null;
		this.#canvasEl = null;
	}
}
