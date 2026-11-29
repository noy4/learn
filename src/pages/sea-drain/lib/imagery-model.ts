import { signal } from '@preact/signals-react';
import type { ImageryVariant } from './data/imagery';

type ImageryStatus = 'idle' | 'loading' | 'ready' | 'error';

export class ImageryModel {
	readonly selectedId = signal('esri-imagery');
	readonly variants = signal<ImageryVariant[]>([]);
	readonly status = signal<ImageryStatus>('idle');
	#lastSelectedId = 'esri-imagery';

	setVariants(variants: ImageryVariant[]): void {
		const selectedId = this.selectedId.peek();
		if (selectedId && !variants.some((variant) => variant.id === selectedId)) {
			this.selectedId.value = '';
		}
		this.variants.value = variants;
	}

	select(id: string): void {
		if (id === this.selectedId.value) return;
		if (id) this.#lastSelectedId = id;
		this.selectedId.value = id;
	}

	toggle(): void {
		if (this.selectedId.peek()) {
			this.select('');
			return;
		}

		const variants = this.variants.peek();
		const variant = variants.find((item) => item.id === this.#lastSelectedId) ?? variants[0];
		if (variant) this.select(variant.id);
	}
}
