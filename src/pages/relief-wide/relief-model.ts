import { effect, signal } from '@preact/signals-react';
import * as THREE from 'three';
import { metersPerUnit, sampleUV, type TerrainMeta } from '../relief/terrain';
import { loadGsiTerrain } from './data/gsi';
import { Viewer } from './viewer';

export type Quality = 128 | 256 | 512;
export type Status = 'idle' | 'loading' | 'ready' | 'error';

const COLOR = '#6f8fa0';

/**
 * GSI 標高タイルを読み込んで表示するビュー。シェーダー無し、単色の
 * MeshStandardMaterial で高さだけを見る。
 */
export class ReliefModel {
	readonly exaggeration = signal(1);
	readonly quality = signal<Quality>(256);
	readonly status = signal<Status>('idle');
	readonly error = signal<string | null>(null);
	/** タイル取得の進捗 0..1 */
	readonly progress = signal(0);

	readonly canvas = signal<HTMLCanvasElement | null>(null);

	setCanvas = (el: HTMLCanvasElement | null): void => {
		this.canvas.value = el;
	};

	#terrain = signal<{ meta: TerrainMeta; heights: Float32Array } | null>(null);
	#built: { quality: Quality; exaggeration: number; heights: Float32Array } | null = null;
	#canvasEl: HTMLCanvasElement | null = null;
	#viewer: Viewer | null = null;
	#mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;
	#token = 0;

	setExaggeration(value: number): void {
		this.exaggeration.value = Math.max(1, Math.min(50, Math.round(value)));
	}

	setQuality(value: Quality): void {
		this.quality.value = value;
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
			const data = await loadGsiTerrain((done, total) => {
				if (token === this.#token) this.progress.value = done / total;
			});
			// 新しい読み込みに追い越されたら破棄。
			if (token !== this.#token) return;
			this.#terrain.value = { meta: data.meta, heights: data.heights };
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
			const terrain = this.#terrain.value;

			if (canvas !== this.#canvasEl) {
				this.#detach();
				if (canvas) {
					this.#canvasEl = canvas;
					// bbox は固定なので、データ到着前に画角を合わせておける。
					this.#viewer = new Viewer(canvas, {
						view: { position: [1.7, 2.0, 4.6], target: [0, 0.1, 0] },
					});
				}
			}
			this.#apply(terrain, quality, exaggeration);
		});

		this.load();

		return () => {
			dispose();
			this.#token += 1;
			this.#detach();
		};
	}

	#apply(
		terrain: { meta: TerrainMeta; heights: Float32Array } | null,
		quality: Quality,
		exaggeration: number,
	): void {
		const stale =
			!this.#mesh ||
			this.#built?.quality !== quality ||
			this.#built.exaggeration !== exaggeration ||
			this.#built.heights !== terrain?.heights;

		if (terrain && this.#viewer && stale) {
			this.#buildMesh(terrain.meta, terrain.heights, quality, exaggeration);
		}
		this.#viewer?.requestRender();
	}

	#buildMesh(meta: TerrainMeta, heights: Float32Array, quality: Quality, exaggeration: number): void {
		const viewer = this.#viewer;
		if (!viewer) return;

		const geometry = buildGeometry(meta, heights, quality, exaggeration);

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
		}

		this.#built = { quality, exaggeration, heights };
	}

	#detach(): void {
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

function buildGeometry(
	meta: TerrainMeta,
	heights: Float32Array,
	quality: Quality,
	exaggeration: number,
): THREE.BufferGeometry {
	const n = quality + 1;
	const units = metersPerUnit(meta);
	const lonSpan = meta.lon1 - meta.lon0;
	const latSpan = meta.lat1 - meta.lat0;
	const midLat = (((meta.lat0 + meta.lat1) / 2) * Math.PI) / 180;
	const aspect = (lonSpan * Math.cos(midLat)) / latSpan;

	const positions = new Float32Array(n * n * 3);

	for (let j = 0; j < n; j++) {
		const v = j / quality;
		for (let i = 0; i < n; i++) {
			const u = i / quality;
			const k = j * n + i;
			const h = sampleUV(heights, meta, u, v);
			positions[k * 3] = (u - 0.5) * aspect * 2;
			positions[k * 3 + 1] = (Math.max(h, 0) / units) * exaggeration;
			positions[k * 3 + 2] = (v - 0.5) * 2;
		}
	}

	const index = new Uint32Array(quality * quality * 6);
	let p = 0;
	for (let j = 0; j < quality; j++) {
		for (let i = 0; i < quality; i++) {
			const a = j * n + i;
			const b = a + 1;
			const c = a + n;
			const d = c + 1;
			index[p++] = a;
			index[p++] = c;
			index[p++] = b;
			index[p++] = b;
			index[p++] = c;
			index[p++] = d;
		}
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	geometry.setIndex(new THREE.BufferAttribute(index, 1));
	geometry.computeVertexNormals();
	geometry.computeBoundingSphere();
	return geometry;
}
