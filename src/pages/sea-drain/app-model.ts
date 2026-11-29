import { effect, signal } from '@preact/signals-react';
import * as THREE from 'three';
import {
	loadTerrainMeta,
	loadTerrainVariant,
	type TerrainFileMeta,
	type TerrainVariant,
} from './data/bin';
import { readImageryVariants, type ImageryVariant } from './data/imagery';
import { buildGeometry, type Quality as GeometryQuality } from './terrain-geometry';
import { BASE_TERRAIN_COLOR, TextureController } from './texture-controller';
import { Viewer } from './viewer';

export type Quality = GeometryQuality;
export type Status = 'idle' | 'loading' | 'ready' | 'error';

/**
 * ビルド済みの広域標高グリッド（terrain.bin）を読み込んで表示するビュー。
 * データセット（GSI / Terrarium / 合成）を切り替えられる。
 * テクスチャ（空中写真など）は terrain.json の `textures` から選べる。
 */
export class AppModel {
	readonly exaggeration = signal(20);
	readonly quality = signal<Quality>(512);
	readonly smooth = signal(true);

	readonly status = signal<Status>('idle');
	readonly error = signal<string | null>(null);
	readonly progress = signal(0);

	readonly source = signal('terrarium');
	readonly variants = signal<TerrainVariant[]>([]);
	readonly meta = signal<TerrainFileMeta | null>(null);

	readonly imagery = signal('esri-imagery');
	readonly imageryVariants = signal<ImageryVariant[]>([]);
	readonly imageryStatus = signal<Status>('idle');

	readonly canvas = signal<HTMLCanvasElement | null>(null);

	setCanvas = (el: HTMLCanvasElement | null): void => {
		this.canvas.value = el;
	};

	#terrain = signal<{ meta: TerrainFileMeta; heights: Int16Array } | null>(null);
	#built: { quality: Quality; exaggeration: number; smooth: boolean; heights: Int16Array } | null =
		null;
	#canvasEl: HTMLCanvasElement | null = null;
	#viewer: Viewer | null = null;
	#texture: TextureController;
	#mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;
	#metaFile: TerrainFileMeta | null = null;
	#token = 0;
	#lastImagery = 'esri-imagery';

	constructor() {
		this.#texture = new TextureController({
			onStatus: (status) => {
				this.imageryStatus.value = status;
			},
			requestRender: () => this.#viewer?.requestRender(),
		});
	}

	setExaggeration(value: number): void {
		this.exaggeration.value = Math.max(1, Math.min(100, Math.round(value)));
	}

	setQuality(value: Quality): void {
		this.quality.value = value;
	}

	toggleSmooth(): void {
		this.smooth.value = !this.smooth.value;
	}

	/** データセットを切り替える（同じ id なら何もしない）。 */
	setSource(id: string): void {
		if (id === this.source.value) return;
		this.source.value = id;
		this.load();
	}

	/** テクスチャを切り替える（'' で単色に戻す）。 */
	setImagery(id: string): void {
		if (id === this.imagery.value) return;
		if (id) this.#lastImagery = id;
		this.imagery.value = id;
		this.#syncTexture();
	}

	toggleImagery(): void {
		if (this.imagery.peek()) {
			this.setImagery('');
			return;
		}

		const variants = this.imageryVariants.peek();
		const variant = variants.find((item) => item.id === this.#lastImagery) ?? variants[0];
		if (variant) this.setImagery(variant.id);
	}

	resetCamera(): void {
		this.#viewer?.resetCamera();
	}

	async load(): Promise<void> {
		const token = ++this.#token;
		this.status.value = 'loading';
		this.error.value = null;
		this.progress.value = 0;

		try {
			const meta = this.#metaFile ?? (await loadTerrainMeta());
			if (token !== this.#token) return;
			this.#metaFile = meta;
			this.variants.value = meta.variants;

			if (!this.source.peek()) {
				this.source.value = meta.default ?? meta.variants[0].id;
			}

			const data = await loadTerrainVariant(meta, this.source.peek(), '/data/', (ratio) => {
				if (token === this.#token) this.progress.value = ratio;
			});
			if (token !== this.#token) return;

			this.meta.value = meta;

			// #terrain を立てると effect が #syncTexture まで走るため、先に variants を用意する。
			const textures = readImageryVariants(meta);
			this.imageryVariants.value = textures;
			if (this.imagery.peek() && !textures.some((t) => t.id === this.imagery.peek())) {
				this.imagery.value = '';
			}
			this.#terrain.value = { meta, heights: data.heights };
			this.status.value = 'ready';
		} catch (err) {
			if (token !== this.#token) return;
			this.error.value = err instanceof Error ? err.message : String(err);
			this.status.value = 'error';
		}
	}

	subscribe(): () => void {
		const dispose = effect(() => {
			const canvas = this.canvas.value;
			const exaggeration = this.exaggeration.value;
			const quality = this.quality.value;
			const smooth = this.smooth.value;
			const terrain = this.#terrain.value;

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
			this.#apply(terrain, quality, smooth, exaggeration);
		});

		this.load();

		return () => {
			dispose();
			this.#token += 1;
			this.#detach();
		};
	}

	#apply(
		terrain: { meta: TerrainFileMeta; heights: Int16Array } | null,
		quality: Quality,
		smooth: boolean,
		exaggeration: number,
	): void {
		const stale =
			!this.#mesh ||
			this.#built?.quality !== quality ||
			this.#built.exaggeration !== exaggeration ||
			this.#built.smooth !== smooth ||
			this.#built.heights !== terrain?.heights;

		if (terrain && this.#viewer && stale) {
			this.#buildMesh(terrain.meta, terrain.heights, quality, smooth, exaggeration);
		}
		this.#syncTexture();
		this.#viewer?.requestRender();
	}

	#buildMesh(
		meta: TerrainFileMeta,
		heights: Int16Array,
		quality: Quality,
		smooth: boolean,
		exaggeration: number,
	): void {
		const viewer = this.#viewer;
		if (!viewer) return;

		const geometry = buildGeometry(meta, heights, quality, smooth, exaggeration);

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

		this.#built = { quality, exaggeration, smooth, heights };
	}

	#syncTexture(): void {
		const id = this.imagery.peek();
		if (id === this.#texture.selectedId) return;
		if (id === '') {
			this.#texture.select('');
			return;
		}

		const variants = this.imageryVariants.peek();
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
