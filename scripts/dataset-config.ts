import { esriPlugin } from './plugins/esri.ts';
import { gsiPlugin } from './plugins/gsi.ts';
import { terrariumPlugin } from './plugins/terrarium.ts';
import type { DatasetPlugin } from './plugins/types.ts';

export type DatasetConfig = {
	outDir: URL;
	cacheDir: URL;
	plugins: DatasetPlugin[];
	bounds: { lon0: number; lon1: number; lat0: number; lat1: number };
	elevation: {
		zoom: number;
		grid: number;
		outputs: { id: string; label: string; sources: string[] }[];
	};
	imagery: { zoom: number; grid: number };
};

export type DatasetContext = {
	config: DatasetConfig;
	runDir: URL;
	prefix: string;
};

export const datasetConfig: DatasetConfig = {
	outDir: new URL('../public/data/', import.meta.url),
	cacheDir: new URL('../.cache/', import.meta.url),
	plugins: [
		gsiPlugin,
		terrariumPlugin,
		esriPlugin,
	],
	bounds: {
		lon0: 127,
		lon1: 147,
		lat0: 26,
		lat1: 46,
	},
	elevation: {
		zoom: 9,
		grid: 4096,
		outputs: [
			{ id: 'terrarium', label: 'Terrarium', sources: ['terrarium'] },
			{ id: 'gsi', label: 'GSI', sources: ['gsi'] },
			{ id: 'merged', label: '合成', sources: ['gsi', 'terrarium'] },
		],
	},
	imagery: { zoom: 9, grid: 8192 },
};
