import { inflateSync } from 'node:zlib';

export function decodePng(buffer: Buffer): { width: number; height: number; rgb: Buffer } {
	if (buffer.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');

	let pos = 8;
	let width = 0;
	let height = 0;
	const idat: Buffer[] = [];

	while (pos < buffer.length) {
		const length = buffer.readUInt32BE(pos);
		const type = buffer.toString('ascii', pos + 4, pos + 8);
		const data = buffer.subarray(pos + 8, pos + 8 + length);
		pos += 12 + length;

		if (type === 'IHDR') {
			width = data.readUInt32BE(0);
			height = data.readUInt32BE(4);
			const bitDepth = data[8];
			const colorType = data[9];
			const interlace = data[12];
			if (bitDepth !== 8 || colorType !== 2 || interlace !== 0) {
				throw new Error(`unsupported PNG: depth=${bitDepth} color=${colorType} interlace=${interlace}`);
			}
		} else if (type === 'IDAT') {
			idat.push(data);
		} else if (type === 'IEND') {
			break;
		}
	}

	const raw = inflateSync(Buffer.concat(idat));
	const bpp = 3;
	const stride = width * bpp;
	const rgb = Buffer.alloc(height * stride);
	let prev = Buffer.alloc(stride);
	let p = 0;

	for (let y = 0; y < height; y++) {
		const filter = raw[p++];
		const line = Buffer.from(raw.subarray(p, p + stride));
		p += stride;

		for (let i = 0; i < stride; i++) {
			const a = i >= bpp ? line[i - bpp] : 0;
			const b = prev[i];
			const c = i >= bpp ? prev[i - bpp] : 0;
			let value = line[i];
			if (filter === 1) value += a;
			else if (filter === 2) value += b;
			else if (filter === 3) value += (a + b) >> 1;
			else if (filter === 4) {
				const pa = Math.abs(b - c);
				const pb = Math.abs(a - c);
				const pc = Math.abs(a + b - 2 * c);
				value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
			}
			line[i] = value & 0xff;
		}

		line.copy(rgb, y * stride);
		prev = line;
	}

	return { width, height, rgb };
}
