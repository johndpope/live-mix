// Bytes written out by hand from the description of a format, with what each
// is beside it. A test of these leans on no writer, which could share a mistake
// with its reader.

const PIECE = /"([^"]*)"|([0-9a-f]{2,})(?:\*(\d+))?/gi

/**
 * The bytes of a text: pairs of hex digits, `00*12` for twelve of them, and
 * letters in quotes. What is behind a bar is for the reader.
 *
 *     "data" 00000000 00000008 | a chunk of eight bytes
 */
export function writtenBytes(text: string): Uint8Array {
  const bytes: number[] = []
  for (const line of text.split('\n')) {
    for (const [, letters, hex, times = '1'] of line.split('|')[0].matchAll(PIECE)) {
      if (letters !== undefined) {
        for (const letter of letters) bytes.push(letter.charCodeAt(0))
        continue
      }
      for (let left = Number(times); left > 0; left -= 1) {
        for (let at = 0; at < hex.length; at += 2) {
          bytes.push(Number.parseInt(hex.slice(at, at + 2), 16))
        }
      }
    }
  }
  return Uint8Array.from(bytes)
}
