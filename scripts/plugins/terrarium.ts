import type { DatasetPlugin, ElevationSource } from './types.ts';

export const terrarium: ElevationSource = {
	id: 'terrarium',
	label: 'Terrarium',
	ext: 'png',
	attribution: 'Terrarium / ETOPO1・GEBCO（海）',
	url: (z: number, x: number, y: number) =>
		`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
	decode: decodeTerrarium,
};

function decodeTerrarium(r: number, g: number, b: number): number | null {
	const height = r * 256 + g + b / 256 - 32768;
	return height < -11000 || height > 9000 ? null : height;
}

export const terrariumPlugin: DatasetPlugin = {
	id: 'terrarium',
	elevation: [terrarium],
};
