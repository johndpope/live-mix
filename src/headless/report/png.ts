// A picture of few colours, and the file it is kept in. It is drawn as one
// number for each dot, a place in a table of colours, and a PNG file can hold
// just that: the table, and the numbers packed by the platform's own deflate.
// No canvas is needed, so it is drawn the same in Node and in a browser.

/** A picture while it is drawn: a place in a table of colours for each dot, row by row from the top. */
export interface Sheet {
  readonly width: number
  readonly height: number
  readonly dots: Uint8Array<ArrayBuffer>
}

/** An empty sheet: every dot has the first colour of the table. */
export const sheetOf = (width: number, height: number): Sheet => ({
  ...{ width, height },
  dots: new Uint8Array(width * height),
})

/** Draws a block, in whole dots. What would lie beside the sheet is left out. */
export function fill(
  { width, height, dots }: Sheet,
  x: number,
  y: number,
  wide: number,
  high: number,
  colour: number,
): void {
  const from = Math.max(0, x)
  const to = Math.min(width, x + wide)
  if (from >= to) return
  const end = Math.min(height, y + high)
  for (let row = Math.max(0, y); row < end; row += 1) {
    dots.fill(colour, row * width + from, row * width + to)
  }
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
/** Eight bits a dot, by a table of colours, packed and filtered in the one way there is for each, row after row. */
const KIND = [8, 3, 0, 0, 0]

/** The bytes of a PNG file. `colours` holds at most 256, each as `0xrrggbb`. */
export async function pngOf(
  { width, height, dots }: Sheet,
  colours: readonly number[],
): Promise<Uint8Array> {
  // Each row stands after a byte that says how it is written, and 0 is as it is.
  // As the difference from the row above it a picture of twenty kilobytes would
  // be two smaller, which is not worth a second way to write one.
  const rows = new Uint8Array(height * (width + 1))
  for (let y = 0; y < height; y += 1) {
    rows.set(dots.subarray(y * width, (y + 1) * width), y * (width + 1) + 1)
  }
  const packed = new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))
  const chunks = [
    chunk('IHDR', [...fourBytes(width), ...fourBytes(height), ...KIND]),
    chunk(
      'PLTE',
      colours.flatMap((colour) => fourBytes(colour).slice(1)),
    ),
    chunk('IDAT', new Uint8Array(await new Response(packed).arrayBuffer())),
    chunk('IEND', []),
  ]
  const file = new Uint8Array(chunks.reduce((sum, { length }) => sum + length, SIGNATURE.length))
  file.set(SIGNATURE)
  let at = SIGNATURE.length
  for (const each of chunks) {
    file.set(each, at)
    at += each.length
  }
  return file
}

/** A whole number as it stands in the file, its largest byte first. */
const fourBytes = (value: number): number[] => [24, 16, 8, 0].map((by) => (value >>> by) & 255)

/** A part of the file: its length, its name, what is in it, and the checksum of the last two. */
function chunk(name: string, data: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  out.set(fourBytes(data.length))
  for (let i = 0; i < 4; i += 1) out[4 + i] = name.charCodeAt(i)
  out.set(data, 8)
  out.set(fourBytes(checksumOf(out.subarray(4, 8 + data.length))), 8 + data.length)
  return out
}

/** What is left of the checksum of each byte (CRC-32, as the format asks for it). */
const REMAINDERS = Int32Array.from({ length: 256 }, (_, byte) => {
  let rest = byte
  for (let bit = 0; bit < 8; bit += 1) rest = (rest >>> 1) ^ (rest & 1 ? 0xedb88320 : 0)
  return rest
})

function checksumOf(bytes: Uint8Array): number {
  let rest = -1
  for (const byte of bytes) rest = (rest >>> 8) ^ REMAINDERS[(rest ^ byte) & 255]
  return ~rest
}
