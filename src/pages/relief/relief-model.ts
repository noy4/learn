import { effect, signal, untracked } from '@preact/signals-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RELIEF_FRAGMENT, RELIEF_VERTEX } from './shader';
import {
	generateTerrain,
	landRatioAt,
	metersPerUnit,
	sampleUV,
	type TerrainMeta,
} from './terrain';

export type Quality = 128 | 256 | 512;

const DEFAULT_CAMERA_POS = [1.05, 1.45, 2.85] as const;
const DEFAULT_TARGET = [0, -0.05, 0] as const;

interface ReliefUniforms extends Record<string, THREE.IUniform> {
	uSea: { value: number };
	uExag: { value: number };
	uMetersPerUnit: { value: number };
	uLightDir: { value: THREE.Vector3 };
	uSunColor: { value: THREE.Vector3 };
	uSkyColor: { value: THREE.Vector3 };
	uGroundColor: { value: THREE.Vector3 };
	uHazeColor: { value: THREE.Vector3 };
	uHazeDensity: { value: number };
	uExposure: { value: number };
	uContour: { value: number };
	uWire: { value: number };
}

export class ReliefModel {
	readonly seaLevel = signal(0);
	readonly exaggeration = signal(10);
	readonly quality = signal<Quality>(512);
	readonly playing = signal(false);
	readonly contour = signal(false);
	readonly wireframe = signal(false);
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
	#mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
	#uniforms: ReliefUniforms | null = null;
	#frame = 0;
	#needsRender = false;
	#sweepFrame = 0;
	#last = 0;

	constructor() {
		this.#terrain = generateTerrain();
		this.landRatio.value = landRatioAt(this.#terrain.heights, this.seaLevel.peek());
	}

	seek(value: number): void {
		this.stop();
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

	toggleContour(): void {
		this.contour.value = !this.contour.value;
	}

	toggleWireframe(): void {
		this.wireframe.value = !this.wireframe.value;
	}

	togglePlayback(): void {
		if (this.playing.value) this.stop();
		else this.play();
	}

	play(): void {
		if (this.playing.value) return;
		if (this.seaLevel.peek() <= -10000) this.seek(0);
		this.playing.value = true;
		this.#last = performance.now();
		this.#sweepFrame = requestAnimationFrame(this.#tick);
	}

	stop(): void {
		if (this.#sweepFrame) cancelAnimationFrame(this.#sweepFrame);
		this.#sweepFrame = 0;
		this.playing.value = false;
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
			const contour = this.contour.value;
			const wireframe = this.wireframe.value;

			if (canvas !== this.#canvasEl) {
				this.#detach();
				if (canvas) this.#attach(canvas);
			}
			this.#apply(sea, exaggeration, quality, contour, wireframe);
		});
		return () => {
			dispose();
			this.stop();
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

		this.#renderer = renderer;
		this.#scene = scene;
		this.#camera = camera;
		this.#controls = controls;

		window.addEventListener('resize', this.#onResize);
		this.#resize();
		this.#requestRender();
	}

	#apply(
		sea: number,
		exaggeration: number,
		quality: Quality,
		contour: boolean,
		wireframe: boolean,
	): void {
		const terrain = this.#terrain;
		if (terrain && this.#renderer && this.#scene && this.#qualityBuilt !== quality) {
			this.#buildMesh(terrain.meta, terrain.heights, quality);
		}
		if (this.#uniforms) {
			untracked(() => {
				this.#uniforms!.uSea.value = sea;
				this.#uniforms!.uExag.value = exaggeration;
				this.#uniforms!.uContour.value = contour ? 1 : 0;
				this.#uniforms!.uWire.value = wireframe ? 1 : 0;
			});
		}
		this.#requestRender();
	}

	#buildMesh(meta: TerrainMeta, heights: Float32Array, quality: Quality): void {
		const scene = this.#scene;
		if (!scene) return;

		const geometry = buildGeometry(meta, heights, quality);
		const metersPerUnitValue = metersPerUnit(meta);

		if (this.#mesh) {
			this.#mesh.geometry.dispose();
			this.#mesh.geometry = geometry;
			this.#uniforms!.uMetersPerUnit.value = metersPerUnitValue;
		} else {
			const uniforms: ReliefUniforms = {
				uSea: { value: this.seaLevel.peek() },
				uExag: { value: this.exaggeration.peek() },
				uMetersPerUnit: { value: metersPerUnitValue },
				uLightDir: { value: new THREE.Vector3(-0.45, 0.62, 0.65).normalize() },
				uSunColor: { value: new THREE.Vector3(1.05, 0.96, 0.84) },
				uSkyColor: { value: new THREE.Vector3(0.30, 0.43, 0.60) },
				uGroundColor: { value: new THREE.Vector3(0.16, 0.17, 0.15) },
				uHazeColor: { value: new THREE.Vector3(0.56, 0.64, 0.76) },
				uHazeDensity: { value: 0.02 },
				uExposure: { value: 0.95 },
				uContour: { value: this.contour.peek() ? 1 : 0 },
				uWire: { value: this.wireframe.peek() ? 1 : 0 },
			};
			const material = new THREE.ShaderMaterial({
				uniforms,
				vertexShader: RELIEF_VERTEX,
				fragmentShader: RELIEF_FRAGMENT,
			});
			const mesh = new THREE.Mesh(geometry, material);
			// Positions lie flat at y=0; height lives in the vertex shader, so the
			// bounding sphere is too thin for correct culling.
			mesh.frustumCulled = false;
			this.#mesh = mesh;
			this.#uniforms = uniforms;
			scene.add(mesh);
		}

		this.#qualityBuilt = quality;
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

	#tick = (now: number): void => {
		if (!this.playing.value) return;
		const dt = Math.min(0.1, (now - this.#last) / 1000);
		this.#last = now;
		const next = this.seaLevel.peek() - 10000 * (dt / 12);
		if (next <= -10000) {
			this.seek(-10000);
			return;
		}
		this.seek(next);
		this.#sweepFrame = requestAnimationFrame(this.#tick);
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
		this.#uniforms = null;
		this.#qualityBuilt = null;

		this.#renderer?.dispose();
		this.#renderer = null;
		this.#scene = null;
		this.#camera = null;
		this.#canvasEl = null;
	}
}

function buildGeometry(meta: TerrainMeta, heights: Float32Array, quality: Quality): THREE.BufferGeometry {
	const n = quality + 1;
	const lonSpan = meta.lon1 - meta.lon0;
	const latSpan = meta.lat1 - meta.lat0;
	const midLat = (((meta.lat0 + meta.lat1) / 2) * Math.PI) / 180;
	const aspect = (lonSpan * Math.cos(midLat)) / latSpan;

	const positions = new Float32Array(n * n * 3);
	const elev = new Float32Array(n * n);
	const slope = new Float32Array(n * n * 2);

	for (let j = 0; j < n; j++) {
		const v = j / quality;
		for (let i = 0; i < n; i++) {
			const u = i / quality;
			const idx = j * n + i;
			elev[idx] = sampleUV(heights, meta, u, v);
			positions[idx * 3] = (u - 0.5) * aspect * 2;
			positions[idx * 3 + 1] = 0;
			positions[idx * 3 + 2] = (v - 0.5) * 2;
		}
	}

	const xStep = (aspect * 2) / quality;
	const zStep = 2 / quality;
	for (let j = 0; j < n; j++) {
		for (let i = 0; i < n; i++) {
			const idx = j * n + i;
			const iL = Math.max(0, i - 1);
			const iR = Math.min(n - 1, i + 1);
			const jU = Math.max(0, j - 1);
			const jD = Math.min(n - 1, j + 1);
			const dhdx = (elev[j * n + iR] - elev[j * n + iL]) / ((iR - iL) * xStep);
			const dhdz = (elev[jD * n + i] - elev[jU * n + i]) / (zStep * (jD - jU));
			slope[idx * 2] = dhdx;
			slope[idx * 2 + 1] = dhdz;
		}
	}

	const index = new Uint32Array(quality * quality * 6);
	let k = 0;
	for (let j = 0; j < quality; j++) {
		for (let i = 0; i < quality; i++) {
			const a = j * n + i;
			const b = a + 1;
			const c = a + n;
			const d = c + 1;
			index[k++] = a;
			index[k++] = c;
			index[k++] = b;
			index[k++] = b;
			index[k++] = c;
			index[k++] = d;
		}
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	geometry.setAttribute('aElev', new THREE.BufferAttribute(elev, 1));
	geometry.setAttribute('aSlope', new THREE.BufferAttribute(slope, 2));
	geometry.setIndex(new THREE.BufferAttribute(index, 1));
	geometry.computeBoundingSphere();
	return geometry;
}
