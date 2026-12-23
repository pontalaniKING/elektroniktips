// Läser måtten ur en WebP-fil, utan att avkoda bilden. Null: filen är inte en WebP.
export function webpSize(file: Buffer): { width: number; height: number } | null {
	if (file.length < 30 || file.toString('latin1', 0, 4) !== 'RIFF' || file.toString('latin1', 8, 12) !== 'WEBP') return null;
	const chunk = file.toString('latin1', 12, 16);
	if (chunk === 'VP8X') return { width: file.readUIntLE(24, 3) + 1, height: file.readUIntLE(27, 3) + 1 };
	if (chunk === 'VP8 ') return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff };
	if (chunk === 'VP8L' && file[20] === 0x2f) {
		const bits = file.readUInt32LE(21);
		return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
	}
	return null;
}
