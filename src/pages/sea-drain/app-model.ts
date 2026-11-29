import { effect, signal } from '@preact/signals-react';
import * as THREE from 'three';
import {
	loadTerrainMeta,
	loadTerrainVariant,
	type TerrainFileMeta,
	type TerrainVariant,
} from './data/bin';
import { loadImagery, readImageryVariants, type ImageryVariant } from './data/imagery';
import { buildGeometry, type Quality as GeometryQuality } from './terrain-geometry';
import { Viewer } from './viewer';

export type Quality = GeometryQuality;
export type Status = 'idle' | 'loading' | 'ready' | 'error';

const COLOR = '#6f8fa0';

/**
 * ビルド済みの広域標高グリッド（terrain.bin）を読み込んで表示するビュー。
 * データセット（GSI / Terrarium / 合成）を切り替えられる。
 * テクスチャ（空中写真など）は terrain.json の `textures` から選べる。
 */
export class AppModel {
	readonly exaggeration = signal(20);
	readonly quality = signal<Quality>(512);
	/** 単セルノイズを抑える 3×3 メディアン。 */
	readonly smooth = signal(true);

	readonly status = signal<Status>('idle');
	readonly error = signal<string | null>(null);
	/** 読み込み中タイルの進捗 0..1 */
	readonly progress = signal(0);

	/** 選択中のデータセット id。 */
	readonly source = signal('terrarium');
	readonly variants = signal<TerrainVariant[]>([]);
	readonly meta = signal<TerrainFileMeta | null>(null);

	/** 選択中のテクスチャ id。'' は単色。 */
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
	#mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;
	#metaFile: TerrainFileMeta | null = null;
	#token = 0;

	#texture: THREE.Texture | null = null;
	#textureId = '';
	#textureToken = 0;
	#textureCache = new Map<string, THREE.Texture>();
	#lastImagery = 'esri-imagery';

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
		this.#applyTexture();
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

			// #terrain を立てると effect が #applyTexture まで走るため、先に variants を用意する。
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
		if (this.imagery.peek() !== this.#textureId) this.#applyTexture();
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
				color: COLOR,
				roughness: 0.9,
				metalness: 0,
				side: THREE.DoubleSide,
			});
			const mesh = new THREE.Mesh(geometry, material);
			this.#mesh = mesh;
			viewer.scene.add(mesh);
			if (this.#texture) this.#setTexture(this.#texture);
		}

		this.#built = { quality, exaggeration, smooth, heights };
	}

	/** imagery signal に合わせてマテリアルの map を差し替える。 */
	#applyTexture(): void {
		const id = this.imagery.value;

		if (id === '') {
			this.#textureId = id;
			this.#textureToken += 1;
			this.#setTexture(null);
			this.imageryStatus.value = 'idle';
			return;
		}

		const variant = this.imageryVariants.peek().find((t) => t.id === id);
		if (!variant) {
			// terrain ロード前は variants が空。#textureId を確定させずに置き、
			// ロード完了で #terrain が立ったときの #apply に再試行させる。
			if (this.imageryVariants.peek().length === 0) return;
			this.#textureId = id;
			this.#textureToken += 1;
			this.#setTexture(null);
			this.imageryStatus.value = 'error';
			return;
		}

		const token = ++this.#textureToken;
		this.#textureId = id;

		const cached = this.#textureCache.get(id);
		if (cached) {
			this.#setTexture(cached);
			this.imageryStatus.value = 'ready';
			return;
		}

		// 先に単色へ戻しておき、読込後に差し替える。
		this.#setTexture(null);
		this.imageryStatus.value = 'loading';
		loadImagery(variant)
			.then((texture) => {
				if (token !== this.#textureToken) {
					texture.dispose();
					return;
				}
				this.#textureCache.set(id, texture);
				this.#setTexture(texture);
				this.imageryStatus.value = 'ready';
			})
			.catch(() => {
				if (token !== this.#textureToken) return;
				this.imageryStatus.value = 'error';
			});
	}

	#setTexture(texture: THREE.Texture | null): void {
		this.#texture = texture;
		if (!this.#mesh) return;
		const material = this.#mesh.material;
		material.map = texture;
		material.color.set(texture ? '#ffffff' : COLOR);
		material.needsUpdate = true;
		this.#viewer?.requestRender();
	}

	#detach(): void {
		if (this.#mesh && this.#viewer) {
			this.#viewer.scene.remove(this.#mesh);
			this.#mesh.geometry.dispose();
			this.#mesh.material.dispose();
			this.#mesh = null;
		}
		for (const texture of this.#textureCache.values()) texture.dispose();
		this.#textureCache.clear();
		this.#texture = null;
		this.#textureId = '';
		this.#textureToken += 1;
		this.#built = null;

		this.#viewer?.dispose();
		this.#viewer = null;
		this.#canvasEl = null;
	}
}
