import type { DatasetPlugin, ElevationSource, ImagerySource } from './types.ts';

export const dem: ElevationSource = {
	id: 'gsi',
	label: 'GSI',
	ext: 'png',
	attribution: '国土地理院 標高タイル dem_png（陸）',
	url: (z: number, x: number, y: number) => `https://cyberjapandata.gsi.go.jp/xyz/dem_png/${z}/${x}/${y}.png`,
	decode: decodeDem,
};

function decodeDem(r: number, g: number, b: number): number | null {
	if (r === 128 && g === 0 && b === 0) return null;
	const value = r * 65536 + g * 256 + b;
	const height = (value >= 0x800000 ? value - 0x1000000 : value) * 0.01;
	return height < -11000 || height > 9000 ? null : height;
}

export const ort: ImagerySource = {
	id: 'gsi-ort',
	label: '国土地理院 空中写真',
	ext: 'jpg',
	attribution: '国土地理院 空中写真 (ort)',
	url: (z: number, x: number, y: number) => `https://cyberjapandata.gsi.go.jp/xyz/ort/${z}/${x}/${y}.jpg`,
};

export const relief: ImagerySource = {
	id: 'gsi-relief',
	label: '国土地理院 色別標高図',
	ext: 'png',
	attribution: '国土地理院 色別標高図 (relief)',
	url: (z: number, x: number, y: number) => `https://cyberjapandata.gsi.go.jp/xyz/relief/${z}/${x}/${y}.png`,
};

export const gsiPlugin: DatasetPlugin = {
	id: 'gsi',
	elevation: [dem],
	imagery: [ort, relief],
};
