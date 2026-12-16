// One small tree, packed by the programs that people pack with, comes out of
// every kind of archive the same to the byte. And what holds for all kinds: how
// a kind is told, how far the work is, and how it makes room for other work.

import { truncateSync } from 'node:fs'
import type * as Disk from 'node:fs/promises'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fromBase64 } from '../../library/__tests__/fixtures/base64'
import { joinBytes, little } from '../../library/__tests__/fixtures/byte-writer'
import { unpack, type UnpackOptions } from '../library/unpack'

/** Every file that was opened to be read from or written to, piece by piece. */
const { opened } = vi.hoisted(() => ({ opened: [] as Disk.FileHandle[] }))
vi.mock('node:fs/promises', async (original) => {
  const disk = await original<typeof Disk>()
  const open: typeof Disk.open = async (...how) => {
    const file = await disk.open(...how)
    opened.push(file)
    return file
  }
  return { ...disk, open }
})

// --- The tree, as it was before it was packed ------------------------------------------------

const LONG =
  'a folder whose name alone is as long as the whole field that a header of the older kind has for it, and longer'

const lines = Array.from({ length: 60 }, (_, i) => `${i}: ${(i * i) % 97}\n`).join('')

/** A saw over 120 frames, half as loud on the right. */
const kick = Array.from({ length: 120 }, (_, i) => ((i * 7) % 64) * 512 - 16384)
  .reduce(
    (out, left) => out.u16(left).u16(left / 2),
    little()
      .text('RIFF')
      .u32(36 + 480)
      .text('WAVEfmt ')
      .u32(16)
      .u16(1)
      .u16(2)
      .u32(44_100)
      .u32(176_400)
      .u16(4)
      .u16(16)
      .text('data')
      .u32(480),
  )
  .done()

/** What is in each file, and null for a folder. */
const TREE: Readonly<Record<string, string | null>> = {
  kit: null,
  [`kit/${LONG}`]: null,
  [`kit/${LONG}/größer ♯.txt`]: lines.slice(0, 200),
  'kit/empty folder': null,
  'kit/kick.wav': Buffer.from(kick).toString('latin1'),
  'kit/nothing': '',
  'kit/read me.txt': lines,
}

// --- The same tree packed ----------------------------------------------------------------------

// GNU tar 1.35 with --format=gnu and gzip -9n, and with --format=posix and xz -9e.
const TAR_GZ = fromBase64(
  'H4sIAAAAAAACA+2Y22sdVRTGv8RYdVnbeL+2bkREpJzMvs4FEQUtCHnyoT4PZk7O4STnyMlo9U/xyX9AEF98FitFRERERESk1vulWm9VW61+M/HFBKMVJg89+wvMzJ691u98k5W9zp6MhvUSOlZCpd63Z2rrefM6tS545zfvB28DlMcu6ImNupwqhRlVb6m3dP/yZLy6PByPOqx/cO4f66+D+/vfQpKmqYNajvXvXCOu/1L1J2sr1VQdHUw2KjUu1ytVrk3GlRpuqHJD8XK1OdeDqglZq1R/WK2tcFzWqlSDqmySJ/02YJM0Go5X1IA5/clUDetDquS44VTTJUTNVv0vuP+b1Fkd+/+s9H+TbO//IY39/yLt/6vTYy8ee5ZBJ595vlc/VccmPAP9f6f1b/X2/m88VBLXf+dKCpWILpQWUygntlC5OA6D+EIZL6FQNkjKuVyyQgUneaEyLZqJVjQzjRPd5KaimZ0a0cznkfmWcQQEjkjIvWgiLNPISBMxZGgjhhBvxRCSBzGEOCeGkJymSHGcIyXnTVI880jJxBASvFhCTCpxJf//9V+tP14//VcP6GJ3fsH7P621TeL+b7fqPxo+NuodLZ/s8P8/bof660S7LfXnllDH/r8beuThw4cX5oFHHzjyUH+9Vou8N4d5PPgcsPjCPBawiJWyLk/MceIlnMAb+Azv4xt8iZ/wC37DHlyC6yC4A1cjwU24D7fjdXyK93AKn+NHnME5QuZxDa6AIqyHG3EvDuI1fIJ38TUjf2DUWUbMcfZyzuzHIdyAAgfwKj7GO/iKx+/582treB8uw2083oPrkfHqOD7C23RzEt/hNB2dxx/YS1e34CrcTWcBt+IVzr6FL+j+NJ3/TNfn6fhSut2Lu3AtHKNfxod4k44/wLd0dYaOfqebBTq5EnfSvcHNF/3zR81k/x9P6sFwvIoO+/+O+//t3//cAcT9/67Vf8oXOLVedfYu/m/1D0Zvrb9Pbax/fP/77+9/lpAsE0uI52MQYoxYQrJcLCFBi22ehQmEaI4aSBDbUII4UlwmjhRrxJGiOSKFU40TK46QzIsjJOWviJCUI0JSzuXtySftTa/bEG/aBG/bdO8alvct2If2Y3zafqjPWgs+bw3Fr6SoqKioqKioqKgO9SfwcqzzACgAAA==',
)
const TAR_XZ = fromBase64(
  '/Td6WFoAAATm1rRGAgAhARwAAAAQz1jM4E//A5VdABcLxoeSWjunj8clDrgP8mkNoWBSt5rgy/XTxlCZEGzZJHqE2c5JcnLVNZbW3cHwek2KR8IZNnDsH8dHMctX7HRjx2gihz4NW9LqEEL0RB7g+6DwGbpbGUjo6Qkz2iDy5LRCWOstVHvGsGGqh2UUdslCf8nP6TiiaLvCWTv0d0OrY9hdw1MCzpYY4xskLmAjm1vApDZahucTWPzh3kInGMBYEoojsXPTFeJLeSXRwhm7/nYhRCNAn/411wDrjm0gcGnKZ5oHs+i/vo7rCJEGAUHkkP5uyM0j7LVHYP1OF92R3Scu+TYgXCioyzGhkLwhLNCQSN3Jm2XiVaTOtZ7YffAtdqjB48k9ecZRsb77Aukcqoif/fpUzhlEuyurMzcuLcvkSz9+b7mZQlRBMR8GFrr4h6QwoFyWibCjKScI2NkmzT++SvIuIAbpgyWOJ3bVlP9koFZiyaF8wmCowanhO3tqyBZm+K5ybt+V8gzVY7kIf6dqTZYv1KJPGHyncaxNM2oJ8tKzXl5/jYhCdwLs3oMD2UF7HeQX00TRZOLB9QxEADha8JzBT6abRitud3BH7Nmp2fmo2StiSxLeARBm7Bzr77xc3z51pW/VV9PJh1KsR+z4kHGNQadR7uZWqxcJs96MyalnyMk3rs7aK/gFqAPq3gA8oUWTKT66GSNPZc+V3OUsSOLwDcbxbl95VQhlsHQLjBA+EYD+GxrcVuQ0hA1Bs+D9iXwpz8wCv7U1Mm4YED6PftJ/PHIM7NGQ7eUW0A4eY1YXiqXxumJCHnabqH+vcsgD74tJ2Q3+wH7wjMVQxbRTDymFBRwe4kHH204SpxThHNQr5iR6cXflldoe+YbNyA09HpJQCs6HnNVVtMm7K8ezw48SFRdiYdgnbFGP/2WfhHxP0FZvVog6oVUoaJ/tEo8V+UoouVnqGDdsxShfuB3H0ZNN/hZCt0OwPVf7GsEGWyW8EskeIZ5WmK97IgdRdjsSik6mSkO4+SlXb+WMTUJmBTZQhSEamyIXPxxSrNcEjfBWAEGOBtYc4bIc3503qxlrsLxxCYGBXeXdlpU4GvpYWr3DNcvZTaE07kVhuob+kHuhrlfh+Tz9LGVGRI62qf8pZ7mIE1AIAKKJq7sHhsmQb7a7td5Vl9w0cWeESc0IOdEbuMoa2fz3GBEA7ANfMbHtb/UpAYTp+RmfoM0k9bSl22JswxKp6UHZhdeoH56yIOEAAAAAAKmtZsDMi3LzAAGxB4CgAQAHEtmNscRn+wIAAAAABFla',
)
// Zip 3.0 with -rX9.
const ZIP = fromBase64(
  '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',
)
// 7-Zip 23.01 with -mx9: LZMA2 in two parts, one of them with delta, and a packed list.
const IN_PARTS = fromBase64(
  'N3q8ryccAAQLzKArRQIAAAAAAAAjAAAAAAAAAJ72EJHgAlgA3l0AGA6AIn1GtgOvlw53NKeWvmIlSwLsAiDz+6r5FNWg4RXf1kZZVLtLNuk47O+Pg6TDuJu36fvAuFKwIO/8a5dACB8E6uiK9ExXtCJ84tTWvbc4xFUPFK5/Tlg3EA6bolI1HYLvptJ2ietQyLrq/229u8OK5jE5uPAklTOL4TPeJ4O/G7ZcwaoEaA9QtlL2fOde5zL99Jv0kFERGm1TkJM05k3fZxEKEsUhZBKbifvYw7ilLbodE1kU5fcbXMImvRjhbWtrYGDgVCRaQBgDr+NVuHMyCcNqWKCsk7xnSRJ6AOACCwBHbQApEkTYslyur73mef8L/qaPfnnn1PDReD2jRGDKxcmDJCfqm8kl+UcpFXo4vEjLhRqd2drAgPLaEt/RJ4nVLvW6c2z+XLkAAAAAAIEzB64xnt1sF2Ta31hwBjt/3jiXNyJftlntmb44cVp8Z148W9DhGVXghSw2P8mcIUOETvcE8Z3E4PokiNu4gUaYjpd697nu7Z9Sk5bRruRAYhbEyo+nlqxGGlSmlGIkKQjC5BSPK0u2F20kdWbycFDskOf+lbKDaajMfUdJfcAJ2CwA6d01Ih/Q1Qd+WBWOFbPk14pfgXMoKQYNsi2OnTUeoTGRzbN+Av9QYtyZqolmsp4xBCpZ6khptcpplFskKib1tll+6IOs6YBLH/jhBYd83L5sT+VqYyRab3XC1W1cu07v4lcSwEwAUcs9fhw+yjK0UlK5j/bECB4JZYNMmXbz0bcGIifS19B06UwAABcGgTUBCYEQAAcLAQABIwMBAQVdABAAAAyDEgoB4hnx/AAA',
)
// The same with -m0=lzma -ms=off -mhc=off: LZMA, a part for each file, and a plain list.
const ONE_BY_ONE = fromBase64(
  'N3q8ryccAATrI18OqgEAAAAAAAAiAwAAAAAAABr4kUQAGA6AIn1GtgOvlw53NKeWvmIlSwLsAiDz+6r5FNWg4RXf1kZZVLtLNuk47O+Pg6TDuJu36fvAuFKwIO/8a5dACB8E6uiK9ExXtCJ84tTWvbc4xFUPFK5/Tlg3EA6bolI1HYLvptJ2ietQyLrq/229u8OK5jE5uPAklTOL4TPeJ4O/GueySgQAGA6AIn1GtgOvlw53NKeWvmIlSwLsAiDz+6r5FNWg4RXf1kZZVLtLNuk47O+Pg6TDuJu36fvAuFKwIO/8a5dACB8E6uiK9ExXtCJ84tTWvbc4xFUPFK5/Tlg3EA6bolI1HYLvptJ2ietQyLrq/229u8OK5jE5uPAklTOL4TPeJ4O/G78LURQjgkkyLq6XpIbbYHSzMHkBhOa7xjNCvGqtB9zUzkee3TKDz2o2C9+7+CojSLinwhd9s53kbF4MdST+qXmpL0AJNQo27kCfNwKdJ4LkNr42/r9OsQAAKRJE2LJcrq+95nn/C/6mj35559Tw0Xg9o0RgysXJgyQn6pvJJflHKRV6OLxIy4UandnawIDy2hLf0SeJ1S71unNs/ly5AAABBAYAAwmAh4DbSAAHCwMAASMDAQEFXQAQAAABIwMBAQVdABAAAAIjAwEBBW0AEAAAIQMBAwEADIDIgZGCDIIMAAgKAWu/4d45GmROZZ4/nwAABQcOAfAPARAZABGCYwBrAGkAdAAAAGsAaQB0AC8AYQAgAGYAbwBsAGQAZQByACAAdwBoAG8AcwBlACAAbgBhAG0AZQAgAGEAbABvAG4AZQAgAGkAcwAgAGEAcwAgAGwAbwBuAGcAIABhAHMAIAB0AGgAZQAgAHcAaABvAGwAZQAgAGYAaQBlAGwAZAAgAHQAaABhAHQAIABhACAAaABlAGEAZABlAHIAIABvAGYAIAB0AGgAZQAgAG8AbABkAGUAcgAgAGsAaQBuAGQAIABoAGEAcwAgAGYAbwByACAAaQB0ACwAIABhAG4AZAAgAGwAbwBuAGcAZQByAAAAawBpAHQALwBlAG0AcAB0AHkAIABmAG8AbABkAGUAcgAAAGsAaQB0AC8AbgBvAHQAaABpAG4AZwAAAGsAaQB0AC8AYQAgAGYAbwBsAGQAZQByACAAdwBoAG8AcwBlACAAbgBhAG0AZQAgAGEAbABvAG4AZQAgAGkAcwAgAGEAcwAgAGwAbwBuAGcAIABhAHMAIAB0AGgAZQAgAHcAaABvAGwAZQAgAGYAaQBlAGwAZAAgAHQAaABhAHQAIABhACAAaABlAGEAZABlAHIAIABvAGYAIAB0AGgAZQAgAG8AbABkAGUAcgAgAGsAaQBuAGQAIABoAGEAcwAgAGYAbwByACAAaQB0ACwAIABhAG4AZAAgAGwAbwBuAGcAZQByAC8AZwByAPYA3wBlAHIAIABvJi4AdAB4AHQAAABrAGkAdAAvAHIAZQBhAGQAIABtAGUALgB0AHgAdAAAAGsAaQB0AC8AawBpAGMAawAuAHcAYQB2AAAAGQAUOgEAAID/RNE4wQEAgP9E0TjBAQCA/0TROMEBAID/RNE4wQEAgP9E0TjBAQCA/0TROMEBAID/RNE4wQEVHgEAEIDtQRCA7UEQgO1BIICkgSCApIEggKSBIIDtiQAA',
)
// The same with -m0=deflate alone, as free libraries of sounds are packed that way.
const DEFLATED = fromBase64(
  'N3q8ryccAATwLAuQGQIAAAAAAAAjAAAAAAAAAL02U7zdj0cRxDAQBP+DQhC8UYE/sGsJxn28Naltf2d8sjNMfkYqzthKZKvO8FKfEa1JtrXO6NQ+Y5mMYciMUsrudspYT5ex51kU6DUj1ARcMhDBbFP85DDM5UAq5E6l5QEr5YkyeaHIGoUJpdhBWXIgXQogPvUv/xGGtxROIxWB6YrE3IqiaQogwQCIoS6kFZfSSii5lEbFlU4FBYUIyA5l0S8lkLmVk4NaHLL9Tn3PLHuVcgaoePPKy6p64Or3mgKSqEVEtt8H/QAL8nRz27Rz165g+zBXfh2526sm9zz4yMDE4LzmH8MZViaGL/58DAmJKYk1C3rmK+xneMDAx8BOEPcxHB+xagajm4hUAwAAAIEzB64xntzLV5aq3xquAxuz6LLLHIHbijALO2ves24318peuDLoKof8kSOKPNuyGNBKrtPjTcJ7xQRkTOOQHGqwxoQKYYvUc0fC90PR265A9axoDDuxItKqwcSlQGE1BnK2h66QwmTChOopX2Q/3ABjAvrUJddyTAkGN1X2Joxe4dscwrJ1pJ8EO8584zfoLyfHgP9D0+X1eslx7bHz9tySjcWHm8IHmZBgOX9tiJAKmKTXcPgbnAGfHldvLnQ2atgAUKaDvdIUIcVKuDXgPMkn6fLCrZQGeg3tKBqnFbHLpO6l2Ll0XvwNGwEYBb+8L2HWSZ3Stk0XISW/tvpvIQX6WrqfSmGJezEAAAAXBoELAQmBDgAHCwEAASMDAQEFXQAQAAAMgxIKAYg/uxAAAA==',
)
// py7zr 1.1.4 with LZMA2 alone.
const IN_ONE_PART = fromBase64(
  'N3q8ryccAAQR0HUD2wIAAAAAAAAXAAAAAAAAAFxbOqfgBGQBxl0AGA6AIn1GtgOvlw53NKeWvmIlSwLsAiDz+6r5FNWg4RXf1kZZVLtLNuk47O+Pg6TDuJu36fvAuFKwIO/8a5dACB8E6uiK9ExXtCJ84tTWvbc4xFUPFK5/Tlg3EA6bolI1HYLvptJ2ietQyLrq/229u8OK5jE5uPAklTOL4TPeJ4O/G6Wpfn1Gy3Om5B5LfQ2yxg7ZPEbPmd0uk/AnZNDJWXphZeuZU47xXNzdsZIbAgy2++uZvLrq5LiyVC283ECtxe9ESdDtgCsVA+Pm5tkT8oiePV3O6gtGZNuI8mLJzMNlQtHZUEpFnE8s9QxNwP9w6psKUAe9m1eQCztBC04Ru0MKu/VwIZbmNX22zF7Tkgi3qVn/jKAyllVU9VPy/y2h6QGWMLV+7W/7sZTMEWm/1gUtEeju4ElnvfS6dmUE2iUIORmBKH/N+PkFncZkpPOzZEnqc1ojZfIvLlPF+f0LkRa8u5VYmL5mnrH3hezHZb3ssgEhYBp2ajGfZAEYMJcSLuLkb8XoQc1oazD+5yjQxL0UFL2H0geAG1bL3BBz8sDqnxKB+TatU42ZDtEXvKX4UFbXy0vCsMOcziG0v8J7IXQpO3ajiQDgAvsBBV0AAIEzB64P1TxibJck0/6zcBaxhokBqUnZQvgfF4cnxTlJ9jyAo6hFeGd8HErXLlb9OTosmylEtmV/0zu5RXjB0FonSaFfpxDoWw5l1eCz2BISeikLmBBwMAk/CoCfPJ8PpwNQVbGjtFvRpqVVRmrnwA9yWbSG7emIAi54X6SCWUcnn3hU/l7dQquhi3FSjI6i9gI7CB40QBh+MyX4JH28KFV6msld+4/5e9QaD8SqQ9j/bEiGDrVNJHpwQ1m/wn4aE+q38pzACbqRMF9N6rM3lPNj8LjyLivkxs30jDhf4S1TR9EAin0C73s0KZKfr7h2+uALly2ZvKymMQg3ccQDAwu1UAAAABcGgc4BCYENAAcLAQABISEBGAyC/AAA',
)
// Ten million zeros by xz 5.4.5 with -9e. To a reader of tar they are an archive that has ended.
const ZEROS = fromBase64(
  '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',
)

const PACKED: readonly (readonly [what: string, archive: Uint8Array])[] = [
  ['a .tar', gunzipSync(TAR_GZ)],
  ['a .tar.gz', TAR_GZ],
  ['a .tar.xz', TAR_XZ],
  ['a .zip', ZIP],
  ['a .7z in a few parts', IN_PARTS],
  ['a .7z with each file by itself', ONE_BY_ONE],
  ['a .7z that is deflated', DEFLATED],
  ['a .7z of another program', IN_ONE_PART],
]

// --- Unpacking it ------------------------------------------------------------------------------

let around: string
let into: string

beforeEach(async () => {
  around = await mkdtemp(join(tmpdir(), 'live-mix-unpack-'))
  into = join(around, 'into')
})

afterEach(() => rm(around, { recursive: true }))

async function unpacked(
  archive: Uint8Array,
  options: Partial<UnpackOptions> = {},
  name = 'archive',
) {
  await writeFile(join(around, name), archive)
  return unpack(join(around, name), into, { mostBytes: 1e6, mostFiles: 100, ...options })
}

/** Everything under a folder, as the tree above is written. */
async function treeIn(folder: string): Promise<Record<string, string | null>> {
  const tree: Record<string, string | null> = {}
  for (const one of await readdir(folder, { recursive: true, withFileTypes: true })) {
    const path = join(one.parentPath, one.name)
    const name = path.slice(folder.length + 1).replaceAll('\\', '/')
    tree[name] = one.isDirectory() ? null : await readFile(path, 'latin1')
  }
  return tree
}

describe('the same tree', () => {
  it.each(PACKED)('comes out of %s to the byte', async (_what, archive) => {
    const { files, bytes, left } = await unpacked(archive)
    expect({ files, bytes, left }).toEqual({ files: 4, bytes: 524 + 200 + lines.length, left: [] })
    expect(await treeIn(into)).toEqual(TREE)
    expect((await readdir(around)).sort()).toEqual(['archive', 'into'])
  })

  it('comes out without the folder that all of it is in', async () => {
    await unpacked(IN_PARTS, { dropTop: true })
    const within = Object.entries(TREE).flatMap(([name, content]) =>
      name.startsWith('kit/') ? [[name.slice(4), content]] : [],
    )
    expect(await treeIn(into)).toEqual(Object.fromEntries(within))
  })
})

describe('the kind of an archive', () => {
  it('is told by how it begins, whatever it is called', async () => {
    expect((await unpacked(IN_PARTS, {}, 'kit.zip')).files).toBe(4)
    await rm(into, { recursive: true })
    expect((await unpacked(ZIP, {}, 'kit.tar.gz')).files).toBe(4)
  })

  it('is one of those that are read, or the file is refused and no folder is made', async () => {
    const page = new TextEncoder().encode('<!DOCTYPE html><title>This link has run out</title>')
    await expect(unpacked(page, {}, 'kit.zip')).rejects.toThrow(
      /^This file is no archive of a kind that is read here, which are .*\.$/,
    )
    await expect(unpacked(new Uint8Array(0))).rejects.toThrow('This archive is an empty file.')
    expect((await readdir(around)).sort()).toEqual(['archive', 'kit.zip'])
  })
})

describe('the work', () => {
  it.each(PACKED)('says how far it is in %s, from nothing to all of it', async (_what, archive) => {
    const told: number[] = []
    await unpacked(archive, { onProgress: (done) => told.push(done) })
    expect(told.length).toBeGreaterThan(1)
    expect(told).toEqual([...told].sort((a, b) => a - b))
    expect(told[0]).toBeGreaterThan(0)
    expect(told.at(-1)).toBe(1)
  })

  it.each(PACKED)('ends in the middle of %s when it is called off', async (_what, archive) => {
    const stop = new AbortController()
    const reason = new Error('called off')
    const run = { signal: stop.signal, onProgress: () => stop.abort(reason) }
    await expect(unpacked(archive, run)).rejects.toBe(reason)
  })

  it.each(PACKED)(
    'leaves no file open, whether it ends well on %s or not',
    async (_what, archive) => {
      opened.length = 0
      await unpacked(archive)
      // The archive itself and the four files.
      expect(opened).toHaveLength(5)
      await rm(into, { recursive: true })
      await expect(unpacked(archive, { mostBytes: 600 })).rejects.toThrow('This archive holds more')
      expect(opened.length).toBeGreaterThan(5)
      expect(opened.map(({ fd }) => fd)).toEqual(opened.map(() => -1))
    },
  )

  it('ends when the archive gets shorter while it is read', async () => {
    // An archive can go on after its end, and this one is read in more than one piece so.
    const long = joinBytes(gunzipSync(TAR_GZ), new Uint8Array(2 ** 18))
    const onProgress = () => truncateSync(join(around, 'archive'), 1000)
    await expect(unpacked(long, { onProgress })).rejects.toThrow('it was cut off')
  })

  describe('that takes long', () => {
    // A clock on which ten milliseconds go by from one look to the next.
    beforeEach(() => {
      let now = 0
      vi.spyOn(performance, 'now').mockImplementation(() => (now += 10))
    })
    afterEach(() => vi.restoreAllMocks())

    it('lets other work go first again and again, even where nothing is written', async () => {
      let turns = 0
      let isOver = false
      const turn = (): void => {
        turns += 1
        if (!isOver) setImmediate(turn)
      }
      setImmediate(turn)
      // All of the archive is read at once, and from then on it is only unpacked.
      const turnsWhenTold: number[] = []
      const onProgress = () => turnsWhenTold.push(turns)
      const out = await unpacked(ZEROS, { mostBytes: 2e7, onProgress })
      isOver = true
      expect(out).toEqual({ files: 0, bytes: 0, left: [] })
      // It comes out in pieces of 64 KB, and each takes longer than the thread is held.
      const [first, last] = turnsWhenTold
      expect(last - first).toBeGreaterThanOrEqual(Math.floor(1e7 / 2 ** 16))
    })

    it.each([
      ['a .tar.gz', gzipSync(new Uint8Array(1e7))],
      ['a .tar.xz', ZEROS],
    ])('ends when that other work calls it off, in %s', async (_what, archive) => {
      const stop = new AbortController()
      const reason = new Error('called off')
      const onProgress = () => setImmediate(() => stop.abort(reason))
      const run = { mostBytes: 2e7, signal: stop.signal, onProgress }
      await expect(unpacked(archive, run)).rejects.toBe(reason)
    })
  })
})
