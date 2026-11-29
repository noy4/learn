import { esriPlugin } from './plugins/esri.ts';
import { gsiPlugin } from './plugins/gsi.ts';
import { terrariumPlugin } from './plugins/terrarium.ts';
import type { DatasetPlugin } from './plugins/types.ts';

export type DatasetConfig = {
	plugins: DatasetPlugin[];
	bounds: { lon0: number; lon1: number; lat0: number; lat1: number };
	elevation: {
		zoom: number;
		grid: number;
		variants: { id: string; label: string; sources: string[] }[];
		default: string;
	};
	imagery: { zoom: number; grid: number };
};

export const datasetConfig: DatasetConfig = {
	plugins: [gsiPlugin, terrariumPlugin, esriPlugin],
	bounds: { lon0: 127, lon1: 147, lat0: 26, lat1: 46 },
	elevation: {
		zoom: 9,
		grid: 4096,
		variants: [
			{ id: 'gsi', label: 'GSI', sources: ['gsi'] },
			{ id: 'terrarium', label: 'Terrarium', sources: ['terrarium'] },
			{ id: 'merged', label: '合成', sources: ['gsi', 'terrarium'] },
		],
		default: 'merged',
	},
	imagery: { zoom: 9, grid: 8192 },
};
