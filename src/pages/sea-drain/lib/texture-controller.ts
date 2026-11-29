import * as THREE from 'three';
import { loadImagery, type ImagerySourceEntry } from './data/imagery';

type TextureStatus = 'idle' | 'loading' | 'ready' | 'error';

type TextureControllerOptions = {
	onStatus: (status: TextureStatus) => void;
	requestRender: () => void;
};

export const BASE_TERRAIN_COLOR = '#6f8fa0';

export class TextureController {
	#material: THREE.MeshStandardMaterial | null = null;
	#texture: THREE.Texture | null = null;
	#textureId = '';
	#token = 0;
	#cache = new Map<string, THREE.Texture>();
	#onStatus: (status: TextureStatus) => void;
	#requestRender: () => void;

	constructor({ onStatus, requestRender }: TextureControllerOptions) {
		this.#onStatus = onStatus;
		this.#requestRender = requestRender;
	}

	get selectedId(): string {
		return this.#textureId;
	}

	setMaterial(material: THREE.MeshStandardMaterial): void {
		this.#material = material;
		this.#setTexture(this.#texture);
	}

	select(id: string, source?: ImagerySourceEntry): void {
		if (id === this.#textureId) return;

		if (id === '') {
			this.#textureId = '';
			this.#token += 1;
			this.#setTexture(null);
			this.#onStatus('idle');
			return;
		}

		const token = ++this.#token;
		this.#textureId = id;

		if (!source) {
			this.#setTexture(null);
			this.#onStatus('error');
			return;
		}

		const cached = this.#cache.get(id);
		if (cached) {
			this.#setTexture(cached);
			this.#onStatus('ready');
			return;
		}

		this.#setTexture(null);
		this.#onStatus('loading');
		loadImagery(source)
			.then((texture) => {
				if (token !== this.#token) {
					texture.dispose();
					return;
				}
				this.#cache.set(id, texture);
				this.#setTexture(texture);
				this.#onStatus('ready');
			})
			.catch(() => {
				if (token !== this.#token) return;
				this.#onStatus('error');
			});
	}

	reset(): void {
		this.#token += 1;
		this.#textureId = '';
		if (this.#material) {
			this.#material.map = null;
			this.#material.color.set(BASE_TERRAIN_COLOR);
			this.#material.needsUpdate = true;
		}
		this.#material = null;
		this.#texture = null;
		for (const texture of this.#cache.values()) texture.dispose();
		this.#cache.clear();
		this.#onStatus('idle');
	}

	#setTexture(texture: THREE.Texture | null): void {
		this.#texture = texture;
		if (!this.#material) return;
		this.#material.map = texture;
		this.#material.color.set(texture ? '#ffffff' : BASE_TERRAIN_COLOR);
		this.#material.needsUpdate = true;
		this.#requestRender();
	}
}
