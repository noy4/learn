import { effect, signal, untracked } from '@preact/signals-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
	generateTerrain,
	landRatioAt,
	metersPerUnit,
	sampleUV,
	type TerrainMeta,
} from '../relief/terrain';

export type Quality = 64 | 96 | 128;

const DEFAULT_CAMERA_POS = [1.05, 1.45, 2.85] as const;
const DEFAULT_TARGET = [0, -0.05, 0] as const;
const LOW = new THREE.Color('#3f8f4f');
const MID = new THREE.Color('#8a7a4f');
const HIGH = new THREE.Color('#f2f5f8');
const SEABED = new THREE.Color('#5c6f7a');

/**
 * Plain three.js version of the relief view: standard materials and vertex
 * colours instead of a custom shader. Height includes the exaggeration, so the
 * sea level only swaps colours and hides submerged cells.
 */
export class TerrainModelSimple {
	readonly seaLevel = signal(0);
	readonly exaggeration = signal(10);
	readonly quality = signal<Quality>(128);
	readonly landRatio = signal(0);

	readonly canvas = signal<HTMLCanvasElement | null>(null);

	setCanvas = (el: HTMLCanvasElement | null): void => {
		this.canvas.value = el;
	};

	#terrain: { meta: TerrainMeta; heights: Float32Array } | null = null;
	#qualityBuilt: Quality | null = null;
	#canvasEl: HTMLCanvasElement | null = null;
	#renderer: THREE.WebGLRenderer | null = null;
	#scene: THREE.Scene | null = null;
	#camera: THREE.PerspectiveCamera | null = null;
	#controls: OrbitControls | null = null;
	#mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;
	#colors: Float32Array | null = null;
	#frame = 0;
	#needsRender = false;

	constructor() {
		this.#terrain = generateTerrain();
		this.landRatio.value = landRatioAt(this.#terrain.heights, this.seaLevel.peek());
	}

	seek(value: number): void {
		const next = Math.max(-10000, Math.min(0, Math.round(value)));
		if (next === this.seaLevel.value) return;
		this.seaLevel.value = next;
		const terrain = this.#terrain;
		if (terrain) this.landRatio.value = landRatioAt(terrain.heights, next);
	}

	setExaggeration(value: number): void {
		this.exaggeration.value = Math.max(1, Math.min(50, Math.round(value)));
	}

	setQuality(value: Quality): void {
		this.quality.value = value;
	}

	resetCamera(): void {
		const camera = this.#camera;
		const controls = this.#controls;
		if (!camera || !controls) return;
		camera.position.set(...DEFAULT_CAMERA_POS);
		controls.target.set(...DEFAULT_TARGET);
		controls.update();
		this.#requestRender();
	}

	subscribe(): () => void {
		const dispose = effect(() => {
			const canvas = this.canvas.value;
			const sea = this.seaLevel.value;
			const exaggeration = this.exaggeration.value;
			const quality = this.quality.value;

			if (canvas !== this.#canvasEl) {
				this.#detach();
				if (canvas) this.#attach(canvas);
			}
			this.#apply(sea, exaggeration, quality);
		});
		return () => {
			dispose();
			this.#detach();
		};
	}

	#attach(canvas: HTMLCanvasElement): void {
		this.#canvasEl = canvas;

		const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

		const scene = new THREE.Scene();
		const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
		camera.position.set(...DEFAULT_CAMERA_POS);

		const controls = new OrbitControls(camera, canvas);
		controls.enableDamping = false;
		controls.minDistance = 0.55;
		controls.maxDistance = 8;
		controls.maxPolarAngle = Math.PI * 0.495;
		controls.target.set(...DEFAULT_TARGET);
		controls.addEventListener('change', this.#requestRender);
		controls.update();
		canvas.style.touchAction = 'none';

		scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x2a2620, 1.4));
		const sun = new THREE.DirectionalLight(0xfff2dc, 2.2);
		sun.position.set(-4, 6, 6);
		scene.add(sun);

		this.#renderer = renderer;
		this.#scene = scene;
		this.#camera = camera;
		this.#controls = controls;

		window.addEventListener('resize', this.#onResize);
		this.#resize();
		this.#requestRender();
	}

	#apply(sea: number, exaggeration: number, quality: Quality): void {
		const terrain = this.#terrain;
		const stale =
			!this.#mesh ||
			this.#qualityBuilt !== quality ||
			this.#mesh.userData.exaggeration !== exaggeration;

		if (terrain && this.#renderer && this.#scene && stale) {
			this.#buildMesh(terrain.meta, terrain.heights, quality, exaggeration, sea);
		}
		this.#paint(sea);
		this.#requestRender();
	}

	#buildMesh(
		meta: TerrainMeta,
		heights: Float32Array,
		quality: Quality,
		exaggeration: number,
		sea: number,
	): void {
		const scene = this.#scene;
		if (!scene) return;

		const n = quality + 1;
		const units = metersPerUnit(meta);
		const lonSpan = meta.lon1 - meta.lon0;
		const latSpan = meta.lat1 - meta.lat0;
		const midLat = (((meta.lat0 + meta.lat1) / 2) * Math.PI) / 180;
		const aspect = (lonSpan * Math.cos(midLat)) / latSpan;

		const positions = new Float32Array(n * n * 3);
		const colors = new Float32Array(n * n * 3);
		const elev = new Float32Array(n * n);

		for (let j = 0; j < n; j++) {
			const v = j / quality;
			for (let i = 0; i < n; i++) {
				const u = i / quality;
				const k = j * n + i;
				const h = sampleUV(heights, meta, u, v);
				elev[k] = h;
				positions[k * 3] = (u - 0.5) * aspect * 2;
				positions[k * 3 + 1] = (Math.max(h, sea) / units) * exaggeration;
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
		geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
		geometry.setIndex(new THREE.BufferAttribute(index, 1));
		geometry.computeVertexNormals();

		if (this.#mesh) {
			this.#mesh.geometry.dispose();
			this.#mesh.geometry = geometry;
		} else {
			const material = new THREE.MeshStandardMaterial({
				vertexColors: true,
				flatShading: true,
				roughness: 0.9,
				metalness: 0,
				side: THREE.DoubleSide,
			});
			const mesh = new THREE.Mesh(geometry, material);
			this.#mesh = mesh;
			scene.add(mesh);
		}

		this.#mesh.userData.exaggeration = exaggeration;
		this.#mesh.userData.elev = elev;
		this.#colors = colors;
		this.#qualityBuilt = quality;
	}

	/** Recolour land by elevation, seabed where the cell is below sea level. */
	#paint(sea: number): void {
		const mesh = this.#mesh;
		const colors = this.#colors;
		if (!mesh || !colors) return;
		const elev = mesh.userData.elev as Float32Array;
		const attr = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
		const tmp = new THREE.Color();

		untracked(() => {
			for (let k = 0; k < elev.length; k++) {
				const h = elev[k];
				if (h < sea) {
					// Seabed cells stay in place but flatten toward the sea floor tint.
					tmp.copy(SEABED).multiplyScalar(0.7);
				} else {
					const t = Math.min(1, h / 4000);
					if (t < 0.5) tmp.copy(LOW).lerp(MID, t * 2);
					else tmp.copy(MID).lerp(HIGH, (t - 0.5) * 2);
				}
				colors[k * 3] = tmp.r;
				colors[k * 3 + 1] = tmp.g;
				colors[k * 3 + 2] = tmp.b;
			}
			attr.needsUpdate = true;
		});
	}

	#requestRender = (): void => {
		this.#needsRender = true;
		if (this.#frame || !this.#renderer) return;
		this.#frame = requestAnimationFrame(this.#renderFrame);
	};

	#renderFrame = (): void => {
		this.#frame = 0;
		if (!this.#needsRender) return;
		this.#needsRender = false;
		const renderer = this.#renderer;
		const scene = this.#scene;
		const camera = this.#camera;
		if (renderer && scene && camera) renderer.render(scene, camera);
	};

	#resize(): void {
		const canvas = this.#canvasEl;
		const renderer = this.#renderer;
		const camera = this.#camera;
		if (!canvas || !renderer || !camera) return;
		const w = canvas.clientWidth;
		const h = canvas.clientHeight;
		if (w === 0 || h === 0) return;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		this.#requestRender();
	}

	#onResize = (): void => {
		this.#resize();
	};

	#detach(): void {
		window.removeEventListener('resize', this.#onResize);
		if (this.#frame) cancelAnimationFrame(this.#frame);
		this.#frame = 0;
		this.#needsRender = false;

		this.#controls?.removeEventListener('change', this.#requestRender);
		this.#controls?.dispose();
		this.#controls = null;

		if (this.#mesh && this.#scene) {
			this.#scene.remove(this.#mesh);
			this.#mesh.geometry.dispose();
			this.#mesh.material.dispose();
		}
		this.#mesh = null;
		this.#colors = null;
		this.#qualityBuilt = null;

		this.#renderer?.dispose();
		this.#renderer = null;
		this.#scene = null;
		this.#camera = null;
		this.#canvasEl = null;
	}
}
