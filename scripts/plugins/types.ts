export type TileSource = {
	id: string;
	label: string;
	ext: string;
	attribution: string;
	url: (z: number, x: number, y: number) => string;
};

export type ElevationSource = TileSource & {
	decode: (r: number, g: number, b: number) => number | null;
};

export type ImagerySource = TileSource;

export type DatasetPlugin = {
	id: string;
	elevation?: ElevationSource[];
	imagery?: ImagerySource[];
};
