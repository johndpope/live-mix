// Files of the xz program, with each of its checksums, in one block and in
// several, and the same files damaged: nothing that was changed may pass.

import { describe, expect, it } from 'vitest'

import { fromBase64 } from '../../library/__tests__/fixtures/base64'
import { joinBytes, little } from '../../library/__tests__/fixtures/byte-writer'
import { Incoming } from '../library/unpack/bytes'
import { crc32 } from '../library/unpack/crc'
import { unxz } from '../library/unpack/xz'

/** What is packed in the files below: lines such as "12: 47". */
const lines = (count: number): Uint8Array =>
  new TextEncoder().encode(
    Array.from({ length: count }, (_, i) => `${i}: ${(i * i) % 97}\n`).join(''),
  )

async function* inPieces(bytes: Uint8Array, length: number): AsyncGenerator<Uint8Array> {
  for (let at = 0; at < bytes.length; at += length) yield bytes.slice(at, at + length)
}

async function unpacked(packed: Uint8Array, length = 1000): Promise<Uint8Array> {
  const all: Uint8Array[] = []
  for await (const piece of unxz(inPieces(packed, length))) {
    all.push(piece.slice())
    // What never ends would also keep the clock from running out, so it is counted here.
    if (all.length > 100_000) throw new Error('There is no end to it.')
  }
  return joinBytes(...all)
}

// Two hundred lines by xz 5.4.5 with --lzma2=preset=9e,dict=64KiB, then with
// -T2 --block-size=800 --check=sha256, with --block-size=800 --check=crc32 and with --check=none.
const WITH_CRC_64 = fromBase64(
  '/Td6WFoAAATm1rRGAgAhAQgAAADYDyMT4AWvAjJdABgOgCJ9RrYDr5cOdzSnlr5iJUsC7AIg8/uq+RTVoOEV39ZGWVS7SzbpOOzvj4Okw7ibt+n7wLhSsCDv/GuXQAgfBOroivRMV7QifOLU1r23OMRVDxSuf05YNxAOm6JSNR2C76bSdonrUMi66v9tvbvDiuYxObjwJJUzi+Ez3ieDvxu/C1EUI4JJMi6ul6SG22B0szB5AYTmu8YzQcn95zx0KAeDjea9kW4MD865JS7n5uxKuNXywzpl1ENWnx5rgsPfSMFyeKzLVmWJJ2II65b71yYWJ1H4inCDL39lMbY8bTfU2refvZxtGbLXkwGdX1fh/mszWlFiqop+Ypzhhxy7bjkXztBFsRVOUMbUG73G1UGOYY/y/JTCCsINsaFG9IXAeWJl9S0H1fLssvEKpOLThJT1zdTVaURK6HzKUconvpEETlb1xeH+n/ciWdGjsnEJzwZFw6eeVDBl1HX7eFUm4s36tnAuNK8gqMB7ZoICmujfnkUR/QdrgOVTj+N4PPi1AZl1SSnuPXPsyNQU9DrU9CyD89HD0Lf9BSRbg45gA7AqZOsVWIaAApt70gS46Qu0dL64iakFR1GHJl+CGayKYcRJ5aqZs1+b627A2wap0YjhmvWvXNqNS42znyDzNsa4lxHiN44l4Df0FsxmVwu/eS5hA3rncBJhYQWiM6ZHpvKdUDG/jYvDYihF6LnNS89cnE5/IwLK+murwnHoiHpkhRlEDMgfp19w/VtdLpBiVAAAAABC8GDB6VqjqgABzgSwCwAAoqwQDLHEZ/sCAAAAAARZWg==',
)
const WITH_SHA_256_IN_BLOCKS_THAT_SAY_THEIR_SIZE = fromBase64(
  '/Td6WFoAAArh+wyhA8D5AqAGIQEIAAAAQLL0kuADHwFxXQAYDoAifUa2A6+XDnc0p5a+YiVLAuwCIPP7qvkU1aDhFd/WRllUu0s26Tjs74+DpMO4m7fp+8C4UrAg7/xrl0AIHwTq6Ir0TFe0Inzi1Na9tzjEVQ8Urn9OWDcQDpuiUjUdgu+m0naJ61DIuur/bb27w4rmMTm48CSVM4vhM94ng78bvwtRFCOCSTIurpekhttgdLMweQGE5rvGM0HJ/ec8dCgHg43mvZFuDA/OuSUu5+bsSrjV8sM6ZdRDVp8ea4LD30jBcnisy1ZliSdiCOuW+9cmFidR+Ipwgy9/ZTG2PG031Nq3n72cbRmy15MBnV9X4f5rM1pRYqqKfmKc4Yccu245F87QRbEVTlDG1Bu9xtVBjmGP8vyUwgrCDbGhRvSFwHliZfUtB9Xy7LLxCqTi04SU9c3U1WlESuh8ylHKJ76RBE5W9cXh/p/3IlnRo7JxCc8GRcOnnlQwZdR1+3hVJuLN+rZwLjSvIKjAe2XLjrgAAAAAib/atVbzsUvMqjOdmyZEjjZpfZM46S0O0QO4kjlmkmQDwKACkAUhAQgAAAAiVtBj4AKPARhdAB0IA1OFx7xyblvq/FOUtwM0vPhnnEs0mjz1VEhEswuvcvWuh4qF8U/OehzbFpGvxu49t9vkC64FVWTjiERo4yk6D+cZ06iL+i5+rkPaLbDuUyDNKsk5DiwF8gGd9opANJBA6twCkixdbu8qnVLjNe4V1rfBgE/Vuo4eDXZp3vLz5D/tnks5BmfezdFGdbZCg1FtpeYgd9YdT0+U7qgoCHbSF3ONzWcA0tbmA/QHtQr1s7EpZapEtTL+7CSVwCXfbnQfwAHketckLxVOHZNQAFNXWgbhXEGwnvK5YoNbVtPWI6SeeifW0rC9Xq4+GWnMmzrfZfzqSyJ1eZfwg+6sGJVMFpZm6pTd54wWwWwAnY4OVNZgfbUKQAAA6LNwMW2aVHAAfuJlSxMofGEEnYlBTB+Qa6aja8Xz6ToAAqkDoAbQApAFAADG3JFVEzqD1wMAAAAAClla',
)
const WITH_CRC_32_IN_BLOCKS_THAT_DO_NOT = fromBase64(
  '/Td6WFoAAAFpIt42AgAhAQgAAADYDyMT4AMfAXFdABgOgCJ9RrYDr5cOdzSnlr5iJUsC7AIg8/uq+RTVoOEV39ZGWVS7SzbpOOzvj4Okw7ibt+n7wLhSsCDv/GuXQAgfBOroivRMV7QifOLU1r23OMRVDxSuf05YNxAOm6JSNR2C76bSdonrUMi66v9tvbvDiuYxObjwJJUzi+Ez3ieDvxu/C1EUI4JJMi6ul6SG22B0szB5AYTmu8YzQcn95zx0KAeDjea9kW4MD865JS7n5uxKuNXywzpl1ENWnx5rgsPfSMFyeKzLVmWJJ2II65b71yYWJ1H4inCDL39lMbY8bTfU2refvZxtGbLXkwGdX1fh/mszWlFiqop+Ypzhhxy7bjkXztBFsRVOUMbUG73G1UGOYY/y/JTCCsINsaFG9IXAeWJl9S0H1fLssvEKpOLThJT1zdTVaURK6HzKUconvpEETlb1xeH+n/ciWdGjsnEJzwZFw6eeVDBl1HX7eFUm4s36tnAuNK8gqMB7ZcuOuAAAAACb3DDgAgAhAQgAAADYDyMT4AKPARhdAB0IA1OFx7xyblvq/FOUtwM0vPhnnEs0mjz1VEhEswuvcvWuh4qF8U/OehzbFpGvxu49t9vkC64FVWTjiERo4yk6D+cZ06iL+i5+rkPaLbDuUyDNKsk5DiwF8gGd9opANJBA6twCkixdbu8qnVLjNe4V1rfBgE/Vuo4eDXZp3vLz5D/tnks5BmfezdFGdbZCg1FtpeYgd9YdT0+U7qgoCHbSF3ONzWcA0tbmA/QHtQr1s7EpZapEtTL+7CSVwCXfbnQfwAHketckLxVOHZNQAFNXWgbhXEGwnvK5YoNbVtPWI6SeeifW0rC9Xq4+GWnMmzrfZfzqSyJ1eZfwg+6sGJVMFpZm6pTd54wWwWwAnY4OVNZgfbUKQAAArjurTwACiQOgBrACkAUAAEzQOBKb41FAAwAAAAABWVo=',
)
const WITH_NO_CHECKSUM = fromBase64(
  '/Td6WFoAAAD/EtlBAgAhAQgAAADYDyMT4AWvAjJdABgOgCJ9RrYDr5cOdzSnlr5iJUsC7AIg8/uq+RTVoOEV39ZGWVS7SzbpOOzvj4Okw7ibt+n7wLhSsCDv/GuXQAgfBOroivRMV7QifOLU1r23OMRVDxSuf05YNxAOm6JSNR2C76bSdonrUMi66v9tvbvDiuYxObjwJJUzi+Ez3ieDvxu/C1EUI4JJMi6ul6SG22B0szB5AYTmu8YzQcn95zx0KAeDjea9kW4MD865JS7n5uxKuNXywzpl1ENWnx5rgsPfSMFyeKzLVmWJJ2II65b71yYWJ1H4inCDL39lMbY8bTfU2refvZxtGbLXkwGdX1fh/mszWlFiqop+Ypzhhxy7bjkXztBFsRVOUMbUG73G1UGOYY/y/JTCCsINsaFG9IXAeWJl9S0H1fLssvEKpOLThJT1zdTVaURK6HzKUconvpEETlb1xeH+n/ciWdGjsnEJzwZFw6eeVDBl1HX7eFUm4s36tnAuNK8gqMB7ZoICmujfnkUR/QdrgOVTj+N4PPi1AZl1SSnuPXPsyNQU9DrU9CyD89HD0Lf9BSRbg45gA7AqZOsVWIaAApt70gS46Qu0dL64iakFR1GHJl+CGayKYcRJ5aqZs1+b627A2wap0YjhmvWvXNqNS42znyDzNsa4lxHiN44l4Df0FsxmVwu/eS5hA3rncBJhYQWiM6ZHpvKdUDG/jYvDYihF6LnNS89cnE5/IwLK+murwnHoiHpkhRlEDMgfp19w/VtdLpBiVAAAAAAAAcYEsAsAAM8uQ+CoAAr8AgAAAAAAWVo=',
)

/** Ninety lines, and no line at all, with nothing more than that. */
const NINETY = fromBase64(
  '/Td6WFoAAATm1rRGAgAhAQgAAADYDyMT4AJfASldABgOgCJ9RrYDr5cOdzSnlr5iJUsC7AIg8/uq+RTVoOEV39ZGWVS7SzbpOOzvj4Okw7ibt+n7wLhSsCDv/GuXQAgfBOroivRMV7QifOLU1r23OMRVDxSuf05YNxAOm6JSNR2C76bSdonrUMi66v9tvbvDiuYxObjwJJUzi+Ez3ieDvxu/C1EUI4JJMi6ul6SG22B0szB5AYTmu8YzQcn95zx0KAeDjea9kW4MD865JS7n5uxKuNXywzpl1ENWnx5rgsPfSMFyeKzLVmWJJ2II65b71yYWJ1H4inCDL39lMbY8bTfU2refvZxtGbLXkwGdX1fh/mszWlFiqop+Ypzhhxy7bjkXztBFsRVOUMbUG73G1UGOYY/y/JTCCsINsaFG9IXAeWKHpsgUDgAAAAAf0o9erTzBcAABxQLgBAAAXuHGKbHEZ/sCAAAAAARZWg==',
)
const NONE = fromBase64('/Td6WFoAAATm1rRGAAAAABzfRCEftvN9AQAAAAAEWVo=')

// Thirty lines with --x86 and with --delta=dist=2 before they were packed.
const THROUGH_X86 = fromBase64(
  '/Td6WFoAAATm1rRGAgEEACEBCADSuXTL4ADAAIFdABgOgCJ9RrYDr5cOdzSnlr5iJUsC7AIg8/uq+RTVoOEV39ZGWVS7SzbpOOzvj4Okw7ibt+n7wLhSsCDv/GuXQAgfBOroivRMV7QifOLU1r23OMRVDxSuf05YNxAOm6JSNR2C76bSdonrUMi66v9tvbvDiuYxObjwJJUzi+Ez3V/74wAAAAAkNpKzHHy8vQABnQHBAQAApBv+kLHEZ/sCAAAAAARZWg==',
)
const THROUGH_DELTA = fromBase64(
  '/Td6WFoAAATm1rRGAgEDAQEhAQh/enes4ADAALRdABgOmh7sOm064nsstvLd0m8cGRnXFuQ61iE0u92f/Hhe9rayMRUW4itKZ/5JQVUqzLY2GfkMv4VeB/hvjdQ+57MKMAsFHZHOAdF8oH+0uH/dA9p/nVmXygYkhrrPe4BBoo1FKb51Lr+KW8L9dALOxnN3xe4rxvYMPOTSiESH4OjhKwmHobfQQt+SQyhFPETImxVdBJAvDlXwjlOCTz1ZXqK11bPY+8etlbhXgGI+qMxNUegxowAkNpKzHHy8vQAB0AHBAQAAFgI4I7HEZ/sCAAAAAARZWg==',
)

const CHECKED: readonly (readonly [how: string, file: Uint8Array])[] = [
  ['with a CRC-64, in one block', WITH_CRC_64],
  ['with a SHA-256, in blocks that say their size', WITH_SHA_256_IN_BLOCKS_THAT_SAY_THEIR_SIZE],
  ['with a CRC-32, in blocks that do not', WITH_CRC_32_IN_BLOCKS_THAT_DO_NOT],
]

describe.each(CHECKED)('an .xz file %s', (_how, file) => {
  it('comes out as it was, whatever the pieces it comes in', async () => {
    for (const length of [1, 7, 1000]) expect(await unpacked(file, length)).toEqual(lines(200))
  })

  it('is refused at every length it could be cut to', async () => {
    for (let length = 1; length < file.length; length += 1) {
      await expect(unpacked(file.subarray(0, length))).rejects.toThrow('it was cut off')
    }
  })

  it('is refused with any one bit turned over', async () => {
    for (let at = 0; at < file.length; at += 1) {
      const packed = file.slice()
      packed[at] ^= 1 << (at % 8)
      await expect(unpacked(packed), `with byte ${at} changed`).rejects.toThrow(
        /^This archive .*\.$/,
      )
    }
  })
})

/**
 * `file` with another byte in its front, in its first block's or in its end, and
 * a checksum there that fits. The end is counted to from behind.
 */
function changed(file: Uint8Array, at: number, byte: number): Uint8Array {
  const other = file.slice()
  other[at < 0 ? file.length + at : at] = byte
  const front = 12 + 4 * file[12]
  const [from, to, sum] = at < 0 ? [-8, -2, -12] : at < 12 ? [6, 8, 8] : [12, front, front]
  const numbers = new DataView(other.buffer)
  numbers.setUint32(sum < 0 ? file.length + sum : sum, crc32(other.subarray(from, to)), true)
  return other
}

const IN_BLOCKS = WITH_SHA_256_IN_BLOCKS_THAT_SAY_THEIR_SIZE

describe('an .xz file', () => {
  it('is read when it has no checksum, and when it has nothing in it', async () => {
    expect(await unpacked(WITH_NO_CHECKSUM)).toEqual(lines(200))
    expect(await unpacked(NONE)).toHaveLength(0)
  })

  it('is read as one when it is several behind each other, with zeros between them', async () => {
    const several = joinBytes(WITH_CRC_64, NONE, new Uint8Array(8), NINETY, new Uint8Array(4))
    expect(await unpacked(several)).toEqual(joinBytes(lines(200), lines(90)))
  })

  it('is read when a block looks back further than the one before it', async () => {
    const letters = 'the same forty letters, at both ends ...'
    // Those letters with 6,000 zeros between them, by liblzma with a dictionary of 64 KiB.
    const far = fromBase64(
      '/Td6WFoAAAFpIt42AgAhAQgAAADYDyMT4Be/AEtdADoaCM522XbTk83gLZzhqx3RadLvjIWBLMr7anBfp0K/rx+9VL92PYkiLorATIlNbSzI2AMmNTVv7PYRAQOa9AybqVeyG3vk3ngAAAAAbCK8+gABY8AvAAAAmv5xXD4wDYsCAAAAAAFZWg==',
    )
    // In front of it lines that say they look back over 4 KiB at most.
    const all = await unpacked(joinBytes(changed(NINETY, 16, 0), far))
    const after = new TextEncoder().encode(`${letters}${'\0'.repeat(6000)}${letters}`)
    expect(all).toEqual(joinBytes(lines(90), after))
  })

  it('takes no more memory than a block has bytes, where that is said', async () => {
    // Each of them says now that it looks back over 4 GB.
    expect(await unpacked(changed(IN_BLOCKS, 20, 40))).toEqual(lines(200))
    await expect(unpacked(changed(WITH_CRC_64, 16, 40))).rejects.toThrow(
      'This archive asks for 4096 MB of memory',
    )
  })

  it('is read on where a block ends just as a piece does, as it is with several threads', async () => {
    // "a kick, " 8,292 times, by xz 5.4.5 with -T2 --block-size=65536 --check=crc32.
    const packed = fromBase64(
      '/Td6WFoAAAFpIt42A8BdgIAEIQEWAAAA8WPLpOD//wBVXQAwiAlm07gFUkzQpeU2Zpl159eqAPWcOScNfZ3z6Z4Sk3XmoBeTqi/HJitIFREqfpPi0v6ehE+A5/3GBdZPGHkJB9SaspibLxoRuKFkl+nJWQq6KaYAAAAAAA8QRywDwBqgBiEBFgAAAAAKIZPy4AMfABJdADCICWbTuAVSTNCl5TZmMdmjgAAAAEg+LLcAAnGAgAQuoAYAAACClPmTm+NRQAMAAAAAAVla',
    )
    // What reads the archive in it asks for lengths of its own.
    const bytes = new Incoming(unxz(inPieces(packed, 1000)))
    const all = await bytes.exactly(8 * 8292)
    expect(new TextDecoder().decode(all)).toBe('a kick, '.repeat(8292))
    expect(await bytes.ended()).toBe(true)
  })

  it.each([
    [
      'another byte in front than there is',
      changed(WITH_CRC_64, 6, 1),
      'it does not begin, or go on, as an .xz file does',
    ],
    [
      'a checksum of a kind that is none',
      changed(WITH_CRC_64, 7, 2),
      'its checksum is of no kind that there is',
    ],
    [
      'a mark at a block that stands for nothing',
      changed(WITH_CRC_64, 13, 4),
      'a header does not say how its block is packed',
    ],
    [
      'more settings for a block than there are',
      changed(WITH_CRC_64, 15, 2),
      'a header does not say how its block is packed',
    ],
    [
      'something between a header and its checksum',
      changed(WITH_CRC_64, 17, 1),
      'a header does not say how its block is packed',
    ],
    [
      'an end behind a list of another length',
      changed(WITH_CRC_64, -8, 9),
      'it does not end as an .xz file does',
    ],
    [
      'the end of a file with another checksum',
      changed(WITH_CRC_64, -3, 1),
      'it does not end as an .xz file does',
    ],
    [
      'a block that is packed in more than it says',
      changed(IN_BLOCKS, 14, 0xf8),
      'a block is not as long as it says',
    ],
    [
      'a block that holds less than it says',
      changed(IN_BLOCKS, 16, 0xa1),
      'a block is not as long as it says',
    ],
  ])('is refused when it has %s', async (_what, file, why) => {
    await expect(unpacked(file)).rejects.toThrow(`This archive is damaged: ${why}`)
  })

  it('is refused when a number in it goes on and on', async () => {
    /** Ninety lines, with a front that says in `number` how many bytes they are. */
    const saying = (...number: readonly number[]) => {
      const front = [0x80, ...number, 0x21, 1, 8]
      while (front.length % 4 < 3) front.push(0)
      front.unshift((front.length + 1) / 4)
      const sum = little()
        .u32(crc32(Uint8Array.from(front)))
        .done()
      return joinBytes(NINETY.subarray(0, 12), Uint8Array.from(front), sum, NINETY.subarray(24))
    }
    const size = lines(90).length
    expect(await unpacked(saying((size & 127) | 128, size >> 7))).toEqual(lines(90))
    const eight = new Array<number>(8).fill(128)
    await expect(unpacked(saying(...eight, 1))).rejects.toThrow('a block is not as long as it says')
    await expect(unpacked(saying(...new Array<number>(160).fill(128), 0))).rejects.toThrow(
      'This archive is damaged: a number in a header is longer than any number',
    )
  })

  it('is refused when something else than zeros follows it', async () => {
    const note = new TextEncoder().encode('and a note of somebody')
    await expect(unpacked(joinBytes(NINETY, note))).rejects.toThrow('This archive is damaged')
    await expect(unpacked(joinBytes(NINETY, new Uint8Array(3)))).rejects.toThrow('cut off')
  })

  it('is refused when its list of blocks is that of another file', async () => {
    /** Where the list begins: the last twelve bytes say how long it is. */
    const listAt = (file: Uint8Array) =>
      file.length - 12 - 4 * (1 + new DataView(file.buffer).getUint32(file.length - 8, true))
    const mixed = joinBytes(
      WITH_CRC_64.subarray(0, listAt(WITH_CRC_64)),
      NINETY.subarray(listAt(NINETY)),
    )
    await expect(unpacked(mixed)).rejects.toThrow('This archive is damaged')
  })

  it('is refused when it has more blocks than any file, since something is kept of each', async () => {
    // The front of a block, and then nothing that is packed in it.
    const block = joinBytes(WITH_NO_CHECKSUM.subarray(12, 24), new Uint8Array(4))
    const packed = new Uint8Array(12 + 65_537 * block.length)
    packed.set(WITH_NO_CHECKSUM.subarray(0, 12))
    for (let at = 12; at < packed.length; at += block.length) packed.set(block, at)
    await expect(unpacked(packed, 65_536)).rejects.toThrow('it has more blocks than any file')
  })

  it('is refused by name when it is packed with more than LZMA2', async () => {
    await expect(unpacked(THROUGH_X86)).rejects.toThrow('packed with a filter for programs')
    await expect(unpacked(THROUGH_DELTA)).rejects.toThrow('packed with the delta filter')
  })
})
