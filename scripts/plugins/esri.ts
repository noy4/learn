import type { DatasetPlugin, ImagerySource } from './types.ts';

export const imagery: ImagerySource = {
	id: 'esri-imagery',
	label: 'Esri World Imagery',
	ext: 'jpg',
	attribution: 'Esri, Maxar, Earthstar Geographics',
	url: (z: number, x: number, y: number) =>
		`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
};

export const esriPlugin: DatasetPlugin = {
	id: 'esri',
	imagery: [imagery],
};
