import { inflateSync } from 'node:zlib';

export interface DecodedPng {
  width: number;
  height: number;
  /** RGBA, row-major, 4 bytes per pixel. */
  rgba: Uint8Array;
}

/**
 * Test-only PNG decoder for what the art build writes: 8-bit RGBA,
 * non-interlaced, filter type 0 on every scanline. Throws on anything else
 * and on a bad chunk CRC, so a malformed sheet fails loudly.
 */
export function decodePng(bytes: Uint8Array): DecodedPng {
  const buf = Buffer.from(bytes);
  const signature = '89504e470d0a1a0a';
  if (buf.subarray(0, 8).toString('hex') !== signature) throw new Error('not a PNG');

  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  let offset = 8;
  for (;;) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('latin1', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    const crc = buf.readUInt32BE(offset + 8 + length);
    if (crc !== crc32(buf.subarray(offset + 4, offset + 8 + length))) {
      throw new Error(`bad CRC on ${type}`);
    }
    offset += 12 + length;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const [bitDepth, colourType, , , interlace] = data.subarray(8);
      if (bitDepth !== 8 || colourType !== 6 || interlace !== 0) {
        throw new Error('expected 8-bit RGBA, non-interlaced');
      }
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const rgba = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1);
    if (raw[start] !== 0) throw new Error(`unsupported filter ${raw[start]} on row ${y}`);
    rgba.set(raw.subarray(start + 1, start + 1 + stride), y * stride);
  }
  return { width, height, rgba };
}

/** Pixel at (x, y) as `RRGGBBAA` hex, for readable assertions. */
export function pixelAt(png: DecodedPng, x: number, y: number): string {
  const i = (y * png.width + x) * 4;
  return Buffer.from(png.rgba.subarray(i, i + 4)).toString('hex');
}

/** Bitwise, unlike the encoder's table: an independent check, kept apart on purpose. */
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
