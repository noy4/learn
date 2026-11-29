import { randomUUID } from 'node:crypto';
import { rename, writeFile } from 'node:fs/promises';
import { datasetConfig } from './dataset-config.ts';
import { buildElevation } from './lib/build-elevation.ts';
import { buildImagery } from './lib/build-imagery.ts';

async function main() {
	const { outDir } = datasetConfig;
	const runId = randomUUID();
	const prefix = `datasets/${runId}/`;
	const runDir = new URL(prefix, outDir);
	const elevation = await buildElevation(datasetConfig, runDir, prefix);
	const imagery = await buildImagery(datasetConfig, runDir, prefix);

	const dataset = {
		bounds: datasetConfig.bounds,
		elevation,
		imagery,
	};
	const temporaryPath = new URL(`dataset.${runId}.json.tmp`, outDir);
	await writeFile(temporaryPath, `${JSON.stringify(dataset, null, 2)}\n`);
	await rename(temporaryPath, new URL('dataset.json', outDir));
	console.log('ok: dataset.json');
}

await main();
